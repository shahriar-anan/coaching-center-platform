package com.coachingcenter.api.files;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.library.Book;
import com.coachingcenter.api.library.BookRepository;
import com.coachingcenter.api.library.Material;

@Service
public class FileAccessService {

	private final PermissionChecker permissions;

	private final BookRepository books;

	public FileAccessService(PermissionChecker permissions, BookRepository books) {
		this.permissions = permissions;
		this.books = books;
	}

	/** A book's file goes to staff who read books, and to students who browse the catalogue when it is the book's cover. */
	public void ensureCanDownload(Material material) {
		if (material.getBookId() != null && permissions.has(Permissions.BOOK_READ)) {
			return;
		}
		if (permissions.has(Permissions.CATALOG_BROWSE) && isBookCover(material)) {
			return;
		}
		if (permissions.has(Permissions.CATALOG_BROWSE)) {
			throw new ApiException(ErrorCode.MATERIAL_FORBIDDEN, HttpStatus.FORBIDDEN, "Material access is denied.");
		}
		throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
	}

	private boolean isBookCover(Material material) {
		return books.findByCoverFileIdAndDeletedAtIsNull(material.getId()).filter(Book::isAvailable).isPresent();
	}

}
