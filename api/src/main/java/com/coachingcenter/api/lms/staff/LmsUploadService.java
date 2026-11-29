package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.actorId;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.actorRole;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.denied;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.tooLarge;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.validation;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.files.ExamImageStorage;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.files.PdfUploads;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsPdfRef;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsSwitch;

/**
 * Uploads for courses (contracts section 3): a PDF (25 MB, checked as a PDF) or a picture (5 MB, through the image pipeline the covers
 * use). Each file is stored with the local storage and listed in {@code lms_files}. A picture is public by its stored name (a random
 * id, as the exam covers are); a PDF is read by staff, and students read theirs through the item's own file path.
 */
@Service
public class LmsUploadService {

	/** The largest PDF a course accepts. */
	public static final long PDF_MAX_BYTES = 25L * 1024 * 1024;

	/** The largest picture a course accepts (a cover or an instructor photo). */
	public static final long IMAGE_MAX_BYTES = 5L * 1024 * 1024;

	static final String KIND_PDF = "PDF";

	static final String KIND_IMAGE = "IMAGE";

	private static final String PUBLIC_PATH = "/api/v1/public/lms/files/";

	private static final String STAFF_PATH = "/api/v1/staff/lms/files/";

	private static final int MAX_DISPLAY_NAME = 500;

	private final JdbcTemplate jdbc;

	private final PdfUploads pdfs;

	private final ExamImageStorage images;

	private final LocalFileStorage files;

	private final LmsSwitch lmsSwitch;

	private final AuditRecorder audit;

	private final LmsDrafts drafts;

	public LmsUploadService(JdbcTemplate jdbc, PdfUploads pdfs, ExamImageStorage images, LocalFileStorage files, LmsSwitch lmsSwitch,
			AuditRecorder audit, LmsDrafts drafts) {
		this.jdbc = jdbc;
		this.pdfs = pdfs;
		this.images = images;
		this.files = files;
		this.lmsSwitch = lmsSwitch;
		this.audit = audit;
		this.drafts = drafts;
	}

	/** Stores an uploaded file of the given kind (PDF or IMAGE) and returns what the course needs to refer to it. */
	@Transactional
	public UploadView upload(String kind, MultipartFile file) {
		if (!KIND_PDF.equals(kind) && !KIND_IMAGE.equals(kind)) {
			throw validation("kind", "Send PDF or IMAGE.");
		}
		String storedName;
		String originalName;
		long byteSize;
		String contentType;
		if (KIND_PDF.equals(kind)) {
			LocalFileStorage.StoredFile stored = pdfs.store(file, PDF_MAX_BYTES);
			storedName = stored.storedFileName();
			originalName = stored.originalFileName();
			byteSize = stored.byteSize();
			contentType = stored.contentType();
		}
		else {
			if (file == null || file.isEmpty()) {
				throw validation("file", "Choose a picture.");
			}
			if (file.getSize() > IMAGE_MAX_BYTES) {
				throw tooLarge();
			}
			ExamImageStorage.StoredExamImage stored = images.store(file);
			if (stored.byteSize() > IMAGE_MAX_BYTES) {
				images.delete(stored.storedFileName());
				throw tooLarge();
			}
			storedName = stored.storedFileName();
			originalName = stored.originalFileName();
			byteSize = stored.byteSize();
			contentType = stored.contentType();
		}
		String name = displayName(originalName);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_files (id, stored_name, original_name, content_type, byte_size, kind, uploaded_by)
				values (?, ?, ?, ?, ?, ?, ?)
				""", id, storedName, name, contentType, byteSize, kind, LmsStaffSupport.actorId());
		audit.record(LmsStaffAudit.FILE_UPLOADED, LmsStaffAudit.FILE, id);
		return new UploadView(storedName, name, byteSize, KIND_IMAGE.equals(kind) ? publicUrl(storedName) : staffUrl(storedName));
	}

	/**
	 * The stored name of a picture given as its public path (or as the bare name), for a field such as a cover or an instructor photo.
	 * Blank is null (no picture). A name that is not a picture upload is a field error.
	 */
	@Transactional(readOnly = true)
	public String imageStoredName(String url, String field) {
		if (url == null || url.isBlank()) {
			return null;
		}
		String name = storedNameOf(url);
		Integer count = jdbc.queryForObject("select count(*) from lms_files where stored_name = ? and kind = ?", Integer.class, name,
				KIND_IMAGE);
		if (count == null || count == 0) {
			throw validation(field, "Upload the picture first.");
		}
		return name;
	}

	/** A picture for anyone, when the switch is on. Only pictures; a PDF is never served this way. */
	@Transactional(readOnly = true)
	public OpenFile openPublicImage(String storedName) {
		if (!lmsSwitch.isEnabled()) {
			throw notFound();
		}
		FileRow row = row(storedName);
		if (!KIND_IMAGE.equals(row.kind())) {
			throw notFound();
		}
		return open(row);
	}

	/**
	 * Any stored course file, for staff (a PDF to preview before it is published, or a picture). An Instructor reads only the files of
	 * their own courses (see {@link #instructorReads}); anyone else with LMS_READ reads any file.
	 */
	@Transactional(readOnly = true)
	public OpenFile openForStaff(String storedName) {
		if (actorRole() == Role.INSTRUCTOR && !instructorReads(storedName)) {
			throw denied();
		}
		return open(row(storedName));
	}

	/**
	 * Whether an Instructor may read a stored file: some course names their instructor profile in its live version or its staged
	 * draft, and the live or staged draft of that same course holds the file (as its cover, routine, a material or an attachment).
	 */
	private boolean instructorReads(String storedName) {
		List<UUID> profiles = jdbc.queryForList("select id from lms_instructors where user_id = ?", UUID.class, actorId());
		if (profiles.isEmpty()) {
			return false;
		}
		List<UUID> courses = jdbc.queryForList("""
				select c.id from lms_courses c
				where exists (select 1 from jsonb_array_elements_text(c.live_draft -> 'instructorIds') as ids(id)
				              join lms_instructors i on i.id = ids.id::uuid where i.user_id = ?)
				   or exists (select 1 from jsonb_array_elements_text(c.staged_draft -> 'instructorIds') as ids(id)
				              join lms_instructors i on i.id = ids.id::uuid where i.user_id = ?)
				""", UUID.class, actorId(), actorId());
		for (UUID course : courses) {
			Optional<LmsCourseDraft> live = drafts.liveOptional(course);
			Optional<LmsCourseDraft> staged = drafts.staged(course);
			boolean named = names(live, profiles) || names(staged, profiles);
			boolean holds = holds(live, storedName) || holds(staged, storedName);
			if (named && holds) {
				return true;
			}
		}
		return false;
	}

	private static boolean names(Optional<LmsCourseDraft> draft, List<UUID> profiles) {
		return draft.map(LmsCourseDraft::instructorIds).filter(Objects::nonNull)
			.map(ids -> ids.stream().anyMatch(profiles::contains)).orElse(false);
	}

	/** Whether a draft refers to the stored file: as its cover, its routine, or a PDF or an attachment of any item. */
	private static boolean holds(Optional<LmsCourseDraft> draft, String storedName) {
		if (draft.isEmpty()) {
			return false;
		}
		LmsCourseDraft course = draft.get();
		if (course.coverUrl() != null && storedName.equals(storedNameOf(course.coverUrl()))) {
			return true;
		}
		if (pdfIs(course.routinePdf(), storedName)) {
			return true;
		}
		if (course.sections() == null) {
			return false;
		}
		for (LmsSectionDraft section : course.sections()) {
			if (section.items() == null) {
				continue;
			}
			for (LmsItemDraft item : section.items()) {
				if (pdfIs(item.pdf(), storedName)) {
					return true;
				}
				if (item.attachments() != null && item.attachments().stream().anyMatch(attachment -> pdfIs(attachment, storedName))) {
					return true;
				}
			}
		}
		return false;
	}

	private static boolean pdfIs(LmsPdfRef ref, String storedName) {
		return ref != null && storedName.equals(ref.storedName());
	}

	public static String publicUrl(String storedName) {
		return storedName == null ? null : PUBLIC_PATH + storedName;
	}

	public static String staffUrl(String storedName) {
		return STAFF_PATH + storedName;
	}

	/** The stored name at the end of a path, without a query string. */
	static String storedNameOf(String url) {
		String path = url.trim();
		int cut = path.indexOf('?');
		if (cut >= 0) {
			path = path.substring(0, cut);
		}
		return path.substring(path.lastIndexOf('/') + 1);
	}

	private FileRow row(String storedName) {
		List<FileRow> rows = jdbc.query("""
				select stored_name, original_name, content_type, byte_size, kind from lms_files where stored_name = ?
				""", (rs, rowNum) -> new FileRow(rs.getString("stored_name"), rs.getString("original_name"),
						rs.getString("content_type"), rs.getLong("byte_size"), rs.getString("kind")), storedName);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private OpenFile open(FileRow row) {
		Path path = files.resolve(row.storedName());
		if (!Files.isRegularFile(path)) {
			throw notFound();
		}
		try {
			InputStream body = Files.newInputStream(path);
			return new OpenFile(body, row.contentType(), row.byteSize(), row.originalName());
		}
		catch (IOException exception) {
			throw notFound();
		}
	}

	private static String displayName(String originalName) {
		if (originalName == null || originalName.isBlank()) {
			return "file";
		}
		String trimmed = originalName.trim();
		return trimmed.length() > MAX_DISPLAY_NAME ? trimmed.substring(0, MAX_DISPLAY_NAME) : trimmed;
	}

	/** An upload as the course editor uses it (the body of the upload call). */
	public record UploadView(String storedName, String name, long byteSize, String url) {
	}

	/** A stored file, open for reading. The caller closes the body (the response does). */
	public record OpenFile(InputStream body, String contentType, long byteSize, String name) {
	}

	private record FileRow(String storedName, String originalName, String contentType, long byteSize, String kind) {
	}

}
