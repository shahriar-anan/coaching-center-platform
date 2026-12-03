package com.coachingcenter.api.auth;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.mail.MailRecipient;
import com.coachingcenter.api.common.error.MasterAdminProtectedException;
import com.coachingcenter.api.users.AdminProfile;
import com.coachingcenter.api.users.AdminProfileRepository;
import com.coachingcenter.api.users.StudentPhotoRepository;
import com.coachingcenter.api.users.StudentPhotoService;
import com.coachingcenter.api.users.StudentProfile;
import com.coachingcenter.api.users.StudentProfileRepository;
import com.coachingcenter.api.users.User;
import com.coachingcenter.api.users.UserRepository;

@Service
public class AuthService {

	private static final Logger log = LoggerFactory.getLogger(AuthService.class);

	private static final String ACTIVE = "ACTIVE";

	private static final String PENDING = "PENDING_ACTIVATION";

	private static final String ACTIVATION = "ACTIVATION";

	private static final String PASSWORD_RESET = "PASSWORD_RESET";

	private static final String EMAIL_VERIFY = "EMAIL_VERIFY";

	private static final String INVALID_CREDENTIALS = "Invalid credentials.";

	private final UserRepository users;

	private final StudentProfileRepository profiles;

	private final AdminProfileRepository adminProfiles;

	private final RefreshTokenRepository refreshTokens;

	private final OneTimeCodeRepository codes;

	private final PasswordEncoder passwords;

	private final SecretHasher hasher;

	private final JwtService jwt;

	private final EmailSender email;

	private final LoginLockout lockout;

	private final AppProperties properties;

	private final RefreshTokenRevocation revocations;

	private final AuditRecorder audit;

	private final StudentPhotoRepository photos;

	private final ApplicationEventPublisher events;

	private final Clock clock;

	private final SecureRandom random = new SecureRandom();

	public AuthService(UserRepository users, StudentProfileRepository profiles, AdminProfileRepository adminProfiles,
			RefreshTokenRepository refreshTokens, OneTimeCodeRepository codes, PasswordEncoder passwords,
			SecretHasher hasher, JwtService jwt, EmailSender email, LoginLockout lockout, AppProperties properties,
			RefreshTokenRevocation revocations, AuditRecorder audit, StudentPhotoRepository photos,
			ApplicationEventPublisher events, Clock clock) {
		this.users = users;
		this.profiles = profiles;
		this.adminProfiles = adminProfiles;
		this.refreshTokens = refreshTokens;
		this.codes = codes;
		this.passwords = passwords;
		this.hasher = hasher;
		this.jwt = jwt;
		this.email = email;
		this.lockout = lockout;
		this.properties = properties;
		this.revocations = revocations;
		this.audit = audit;
		this.photos = photos;
		this.events = events;
		this.clock = clock;
	}

	@Transactional
	public User register(String fullName, String phone, String emailAddress, String password) {
		// The phone is optional (4 Dec): an account without one stores null, never "".
		String normalizedPhone = phone == null || phone.isBlank() ? null : PhoneNumbers.normalize(phone);
		String normalizedEmail = normalizeEmail(emailAddress);
		if (normalizedPhone != null && users.findByPhoneAndDeletedAtIsNull(normalizedPhone).isPresent()) {
			throw new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
		}
		if (users.findByEmailAndDeletedAtIsNull(normalizedEmail).isPresent()) {
			throw new ApiException(ErrorCode.DUPLICATE_EMAIL, HttpStatus.CONFLICT, "Email is already in use.");
		}
		User user = new User();
		user.setPhone(normalizedPhone);
		user.setEmail(normalizedEmail);
		user.setPasswordHash(passwords.encode(password));
		user.setRole(Role.STUDENT.name());
		user.setStatus(ACTIVE);
		user = users.save(user);
		StudentProfile profile = new StudentProfile();
		profile.setUserId(user.getId());
		profile.setFullName(fullName.trim());
		profile.setStudentCode(nextStudentCode());
		profiles.save(profile);
		issueCode(user, EMAIL_VERIFY, null, clock.instant().plusSeconds(properties.auth().emailCodeMinutes() * 60L));
		return user;
	}

	/** An activation code that lasts the configured number of days (the students and staff the admin makes). */
	@Transactional
	public String issueActivationCode(User user, UUID createdBy) {
		return issueActivationCode(user, createdBy,
				clock.instant().plusSeconds(properties.auth().activationCodeDays() * 24L * 60L * 60L));
	}

	/**
	 * An activation code that expires at the given time (the desk's code lasts 10 minutes). Any earlier unused code of the account stops
	 * working. The mail goes only to an account that has an address.
	 */
	@Transactional
	public String issueActivationCode(User user, UUID createdBy, Instant expiresAt) {
		String code = issueActivationCodeUnmailed(user, createdBy, expiresAt);
		if (hasEmail(user)) {
			sendQuietly(() -> email.sendActivation(recipient(user), code));
		}
		return code;
	}

	/**
	 * An activation code for a caller that mails it itself (the offline admission onboarding, plan section 7). Any earlier unused code of
	 * the account stops working. No mail is sent from here.
	 */
	@Transactional
	public String issueActivationCodeUnmailed(User user, UUID createdBy, Instant expiresAt) {
		if (user.getDeletedAt() != null) {
			throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
		}
		if (!PENDING.equals(user.getStatus())) {
			throw new ApiException(ErrorCode.ACTIVATION_NOT_PENDING, HttpStatus.CONFLICT,
					"Only a pending account can receive an activation code.");
		}
		String code = issueCode(user, ACTIVATION, createdBy, expiresAt);
		audit.record(AuditRecorder.ACTIVATION_CODE_ISSUED, user.getId());
		return code;
	}

	@Transactional(noRollbackFor = ApiException.class)
	public void activate(String phone, String code, String password) {
		activate(null, phone, code, password);
	}

	/**
	 * Activates a pending account with its code (plan section 5, Q5): the account is found by its email when one is given, else by its
	 * phone. The code is single use and five wrong tries lock it.
	 */
	@Transactional(noRollbackFor = ApiException.class)
	public void activate(String email, String phone, String code, String password) {
		if ((email == null || email.isBlank()) && (phone == null || phone.isBlank())) {
			throw invalidCode();
		}
		User user = email != null && !email.isBlank()
				? users.findByEmailAndDeletedAtIsNull(normalizeEmail(email)).orElseThrow(this::invalidCode)
				: users.findByPhoneAndDeletedAtIsNull(PhoneNumbers.normalize(phone)).orElseThrow(this::invalidCode);
		OneTimeCode match = codes.findFirstByUserIdAndPurposeAndCodeHashOrderByCreatedAtDesc(user.getId(), ACTIVATION,
				hasher.sha256(code)).orElse(null);
		if (match == null) {
			recordFailedCode(user.getId(), ACTIVATION);
			throw invalidCode();
		}
		acceptCode(match);
		// The student proved they hold this address by answering the code that was mailed to it.
		if (email != null && !email.isBlank() && user.getEmailVerifiedAt() == null) {
			user.setEmailVerifiedAt(clock.instant());
		}
		user.setPasswordHash(passwords.encode(password));
		user.setStatus(ACTIVE);
		events.publishEvent(new UserActivated(user.getId()));
	}

	@Transactional
	public IssuedTokens login(String identifier, String password, ClientType clientType, String ip, String userAgent) {
		String key = identifier.trim().toLowerCase();
		if (lockout.isLocked(key, ip)) {
			throw new ApiException(ErrorCode.LOGIN_LOCKED, HttpStatus.TOO_MANY_REQUESTS, INVALID_CREDENTIALS);
		}
		User user = findForLogin(identifier);
		if (user == null || user.getPasswordHash() == null || !ACTIVE.equals(user.getStatus())
				|| !passwords.matches(password, user.getPasswordHash())) {
			lockout.recordFailure(key, ip);
			throw new ApiException(ErrorCode.INVALID_CREDENTIALS, HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS);
		}
		user.setLastLoginAt(Instant.now());
		return issueTokens(user, clientType, ip, userAgent, UUID.randomUUID());
	}

	@Transactional
	public IssuedTokens refresh(String rawToken, ClientType clientType, String ip, String userAgent) {
		RefreshToken current = refreshTokens.findByTokenHash(hasher.sha256(rawToken)).orElseThrow(this::invalidRefresh);
		if (current.getReplacedBy() != null) {
			revocations.revokeFamily(current.getFamilyId());
			throw invalidRefresh();
		}
		if (current.getRevokedAt() != null || current.getExpiresAt().isBefore(Instant.now())) {
			throw invalidRefresh();
		}
		User user = users.findByIdAndDeletedAtIsNull(current.getUserId()).orElseThrow(this::invalidRefresh);
		if (!ACTIVE.equals(user.getStatus())) {
			throw invalidRefresh();
		}
		IssuedTokens issued = issueTokens(user, clientType, ip, userAgent, current.getFamilyId());
		current.setRevokedAt(Instant.now());
		current.setReplacedBy(issued.refreshTokenId());
		return issued;
	}

	@Transactional
	public void logout(String rawToken) {
		if (rawToken == null || rawToken.isBlank()) {
			throw invalidRefresh();
		}
		RefreshToken current = refreshTokens.findByTokenHash(hasher.sha256(rawToken)).orElseThrow(this::invalidRefresh);
		if (current.getRevokedAt() == null) {
			current.setRevokedAt(Instant.now());
		}
	}

	@Transactional
	public IssuedTokens issueWebSession(UUID userId, String ip, String userAgent) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		if (!Role.STUDENT.name().equals(user.getRole())) {
			throw new ApiException(ErrorCode.GOOGLE_ROLE_NOT_ALLOWED, HttpStatus.FORBIDDEN,
					"Google sign-in is for students.");
		}
		if (!ACTIVE.equals(user.getStatus())) {
			throw new ApiException(ErrorCode.GOOGLE_ACCOUNT_INACTIVE, HttpStatus.FORBIDDEN,
					"This account cannot sign in.");
		}
		user.setLastLoginAt(Instant.now());
		return issueTokens(user, ClientType.WEB, ip, userAgent, UUID.randomUUID());
	}

	@Transactional
	public void setPhone(UUID userId, String phone) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		if (user.getPhone() != null && !user.getPhone().isBlank()) {
			throw new ApiException(ErrorCode.PHONE_ALREADY_SET, HttpStatus.CONFLICT, "Phone number is already set.");
		}
		String normalizedPhone = PhoneNumbers.normalize(phone);
		if (users.findByPhoneAndDeletedAtIsNull(normalizedPhone).isPresent()) {
			throw new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
		}
		user.setPhone(normalizedPhone);
		try {
			users.saveAndFlush(user);
		}
		catch (DataIntegrityViolationException exception) {
			throw new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
		}
	}

	/** A student's own display name, 1 to 100 characters after trimming. Staff names stay as they were created. */
	@Transactional
	public void changeName(UUID userId, String fullName) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		if (!"STUDENT".equals(user.getRole())) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Only a student can change the name here.");
		}
		String name = fullName == null ? "" : fullName.trim();
		if (name.isEmpty() || name.length() > 100) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
		StudentProfile profile = profiles.findById(userId).orElseThrow(this::unauthenticated);
		profile.setFullName(name);
	}

	public String allocateStudentCode() {
		return nextStudentCode();
	}

	/**
	 * Changes the own password and ends the account's other sessions. The session that made the change keeps
	 * going when its refresh token is given (the web cookie); without one every session ends.
	 */
	@Transactional
	public void changePassword(UUID userId, String currentPassword, String newPassword, String presentedRefresh) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		if (user.getPasswordHash() == null || !passwords.matches(currentPassword, user.getPasswordHash())) {
			throw new ApiException(ErrorCode.CURRENT_PASSWORD_INVALID, HttpStatus.BAD_REQUEST,
					"Current password is incorrect.");
		}
		user.setPasswordHash(passwords.encode(newPassword));
		RefreshToken current = presentedRefresh == null ? null
				: refreshTokens.findByTokenHash(hasher.sha256(presentedRefresh))
					.filter(token -> token.getUserId().equals(userId) && token.getRevokedAt() == null)
					.orElse(null);
		if (current != null) {
			refreshTokens.revokeOtherFamilies(userId, current.getFamilyId(), Instant.now());
		}
		else {
			refreshTokens.revokeAllForUser(userId, Instant.now());
		}
		audit.record(AuditRecorder.PASSWORD_CHANGED, user.getId());
		if (hasEmail(user)) {
			sendQuietly(() -> email.sendPasswordChanged(recipient(user)));
		}
	}

	@Transactional
	public void changePhone(UUID userId, String currentPassword, String phone) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		if (user.getPasswordHash() == null || !passwords.matches(currentPassword, user.getPasswordHash())) {
			throw new ApiException(ErrorCode.CURRENT_PASSWORD_INVALID, HttpStatus.BAD_REQUEST,
					"Current password is incorrect.");
		}
		String normalizedPhone = PhoneNumbers.normalize(phone);
		if (normalizedPhone.equals(user.getPhone())) {
			return;
		}
		if (users.findByPhoneAndDeletedAtIsNull(normalizedPhone).isPresent()) {
			throw new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
		}
		user.setPhone(normalizedPhone);
		try {
			users.saveAndFlush(user);
		}
		catch (DataIntegrityViolationException exception) {
			throw new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
		}
		audit.record(AuditRecorder.PHONE_CHANGED, user.getId());
		if (hasEmail(user)) {
			sendQuietly(() -> email.sendPhoneChanged(recipient(user)));
		}
	}

	@Transactional
	public void forgotPassword(String emailAddress) {
		String normalized = normalizeEmail(emailAddress);
		users.findByEmailAndDeletedAtIsNull(normalized).ifPresentOrElse(user -> {
			if (!ACTIVE.equals(user.getStatus()) || Role.MASTER_ADMIN.name().equals(user.getRole())) {
				hasher.sha256(normalized);
				return;
			}
			String raw = issueCode(user, PASSWORD_RESET, null,
					clock.instant().plusSeconds(properties.auth().resetCodeMinutes() * 60L));
			sendQuietly(() -> email.sendPasswordReset(recipient(user), raw));
		}, () -> hasher.sha256(normalized));
	}

	/**
	 * A password reset code for staff to hand to the student (16 Nov): nothing is mailed, and the code works on the reset page exactly as
	 * an emailed one does, for the same minutes. An earlier unused reset code stops working. Only an active student account.
	 */
	@Transactional
	public String issuePasswordResetCodeUnmailed(User user, UUID createdBy) {
		if (user.getDeletedAt() != null) {
			throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
		}
		if (!ACTIVE.equals(user.getStatus())) {
			throw new ApiException(ErrorCode.ACCOUNT_NOT_ACTIVE, HttpStatus.CONFLICT,
					"Only an active account can reset its password. A pending one gets an activation code instead.");
		}
		String code = issueCode(user, PASSWORD_RESET, createdBy, clock.instant().plusSeconds(properties.auth().resetCodeMinutes() * 60L));
		audit.record(AuditRecorder.PASSWORD_RESET_CODE_ISSUED, user.getId());
		return code;
	}

	public void padResetResponse(long startedNanos) {
		int floorMillis = properties.auth().resetResponseFloorMillis();
		if (floorMillis <= 0) {
			return;
		}
		long remaining = java.time.Duration.ofMillis(floorMillis).toNanos() - (System.nanoTime() - startedNanos);
		if (remaining > 0) {
			java.util.concurrent.locks.LockSupport.parkNanos(remaining);
		}
	}

	/** Ends every refresh session of the account, so a suspended account cannot get a new access token. */
	@Transactional
	public void endSessions(UUID userId) {
		refreshTokens.revokeAllForUser(userId, Instant.now());
	}

	@Transactional
	public void resetPassword(String code, String newPassword) {
		OneTimeCode match = codes.findFirstByPurposeAndCodeHashOrderByCreatedAtDesc(PASSWORD_RESET, hasher.sha256(code))
			.orElseThrow(this::invalidCode);
		User user = users.findByIdAndDeletedAtIsNull(match.getUserId()).orElseThrow(this::invalidCode);
		if (Role.MASTER_ADMIN.name().equals(user.getRole())) {
			throw new MasterAdminProtectedException();
		}
		acceptCode(match);
		user.setPasswordHash(passwords.encode(newPassword));
		refreshTokens.revokeAllForUser(user.getId(), Instant.now());
		audit.record(AuditRecorder.PASSWORD_RESET, user.getId());
		if (hasEmail(user)) {
			sendQuietly(() -> email.sendPasswordChanged(recipient(user)));
		}
	}

	@Transactional
	public void verifyEmail(String code) {
		OneTimeCode match = codes.findFirstByPurposeAndCodeHashOrderByCreatedAtDesc(EMAIL_VERIFY, hasher.sha256(code))
			.orElseThrow(this::invalidCode);
		acceptCode(match);
		User user = users.findByIdAndDeletedAtIsNull(match.getUserId()).orElseThrow(this::invalidCode);
		user.setEmailVerifiedAt(Instant.now());
	}

	@Transactional
	public void resendEmailVerification(String emailAddress) {
		users.findByEmailAndDeletedAtIsNull(normalizeEmail(emailAddress)).ifPresent(user -> {
			if (user.getEmailVerifiedAt() != null) {
				return;
			}
			issueCode(user, EMAIL_VERIFY, null,
					clock.instant().plusSeconds(properties.auth().emailCodeMinutes() * 60L));
		});
	}

	@Transactional(readOnly = true)
	public MeView me(UUID userId) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElseThrow(this::unauthenticated);
		StudentProfile profile = profiles.findById(userId).orElse(null);
		// Admins, instructors and the Master Admin keep their name in the admin profile, not the student one.
		String fullName = profile != null ? profile.getFullName()
				: adminProfiles.findById(userId).map(AdminProfile::getFullName).orElse(null);
		// Only a student has a picture; for anyone else the URL stays null even if an old row exists.
		String photoUrl = Role.STUDENT.name().equals(user.getRole())
				? photos.findById(userId).map(StudentPhotoService::photoPath).orElse(null)
				: null;
		return new MeView(user.getId(), user.getPhone(), user.getEmail(), user.getEmailVerifiedAt(), user.getRole(),
				user.getStatus(), fullName,
				profile == null ? null : profile.getStudentCode(),
				false, user.getPhone() != null && !user.getPhone().isBlank(), photoUrl);
	}

	private IssuedTokens issueTokens(User user, ClientType clientType, String ip, String userAgent, UUID familyId) {
		String rawRefresh = randomToken();
		RefreshToken token = new RefreshToken();
		token.setUserId(user.getId());
		token.setTokenHash(hasher.sha256(rawRefresh));
		token.setFamilyId(familyId);
		token.setClientType(clientType.name());
		token.setExpiresAt(Instant.now().plusSeconds(properties.auth().refreshTokenDays() * 24L * 60L * 60L));
		token.setCreatedAt(Instant.now());
		token.setIp(ip);
		token.setUserAgent(userAgent);
		token = refreshTokens.save(token);
		String access = jwt.issue(user.getId(), Role.valueOf(user.getRole()));
		return new IssuedTokens(access, jwt.accessTokenSeconds(), rawRefresh, token.getId());
	}

	/** A new code of this purpose. Every earlier unused code of the same purpose is marked used, so only the newest one works. */
	private String issueCode(User user, String purpose, UUID createdBy, Instant expiresAt) {
		Instant now = clock.instant();
		for (OneTimeCode existing : codes.findByUserIdAndPurposeAndUsedAtIsNull(user.getId(), purpose)) {
			existing.setUsedAt(now);
		}
		String raw = randomCode();
		OneTimeCode code = new OneTimeCode();
		code.setUserId(user.getId());
		code.setPurpose(purpose);
		code.setCodeHash(hasher.sha256(raw));
		code.setExpiresAt(expiresAt);
		code.setFailedAttempts(0);
		code.setCreatedBy(createdBy);
		code.setCreatedAt(now);
		codes.save(code);
		if (EMAIL_VERIFY.equals(purpose)) {
			sendQuietly(() -> email.sendEmailVerification(recipient(user), raw));
		}
		return raw;
	}

	/** Whether the account has an address to mail. A desk account has none until its form is submitted (V87). */
	public static boolean hasEmail(User user) {
		return user.getEmail() != null && !user.getEmail().isBlank();
	}

	/** The address, name and role a mail needs to greet the person and link to the right site. */
	private MailRecipient recipient(User user) {
		StudentProfile student = profiles.findById(user.getId()).orElse(null);
		String name = student != null ? student.getFullName()
				: adminProfiles.findById(user.getId()).map(AdminProfile::getFullName).orElse(null);
		Role role;
		try {
			role = Role.valueOf(user.getRole());
		}
		catch (IllegalArgumentException | NullPointerException exception) {
			role = null;
		}
		return new MailRecipient(user.getEmail(), name, role);
	}

	private void sendQuietly(Runnable send) {
		try {
			send.run();
		}
		catch (RuntimeException exception) {
			log.warn("Email send failed error={}", exception.getClass().getSimpleName());
		}
	}

	private void acceptCode(OneTimeCode code) {
		if (code.getUsedAt() != null) {
			throw new ApiException(ErrorCode.CODE_ALREADY_USED, HttpStatus.BAD_REQUEST, "Code is no longer valid.");
		}
		if (code.getFailedAttempts() >= properties.auth().codeMaxAttempts()) {
			throw new ApiException(ErrorCode.CODE_ATTEMPTS_EXCEEDED, HttpStatus.BAD_REQUEST, "Code is no longer valid.");
		}
		if (code.getExpiresAt().isBefore(clock.instant())) {
			throw new ApiException(ErrorCode.CODE_EXPIRED, HttpStatus.BAD_REQUEST, "Code is no longer valid.");
		}
		code.setUsedAt(clock.instant());
	}

	private void recordFailedCode(UUID userId, String purpose) {
		codes.findFirstByUserIdAndPurposeAndUsedAtIsNullOrderByCreatedAtDesc(userId, purpose).ifPresent(code -> {
			int attempts = code.getFailedAttempts() + 1;
			code.setFailedAttempts(attempts);
			if (attempts >= properties.auth().codeMaxAttempts()) {
				code.setUsedAt(clock.instant());
			}
		});
	}

	private User findForLogin(String identifier) {
		String trimmed = identifier.trim();
		if (trimmed.contains("@")) {
			return users.findByEmailAndDeletedAtIsNull(normalizeEmail(trimmed)).orElse(null);
		}
		try {
			return users.findByPhoneAndDeletedAtIsNull(PhoneNumbers.normalize(trimmed)).orElse(null);
		}
		catch (ApiException exception) {
			return null;
		}
	}

	private String nextStudentCode() {
		for (int attempt = 0; attempt < 5; attempt++) {
			String code = "S" + (10000000 + random.nextInt(90000000));
			if (!profiles.existsByStudentCode(code)) {
				return code;
			}
		}
		throw new IllegalStateException("Could not allocate a student code.");
	}

	private String randomCode() {
		char[] alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
		char[] value = new char[8];
		for (int index = 0; index < value.length; index++) {
			value[index] = alphabet[random.nextInt(alphabet.length)];
		}
		return new String(value);
	}

	private String randomToken() {
		byte[] bytes = new byte[32];
		random.nextBytes(bytes);
		return java.util.HexFormat.of().formatHex(bytes);
	}

	private static String normalizeEmail(String email) {
		return email.trim().toLowerCase();
	}

	private ApiException invalidCode() {
		return new ApiException(ErrorCode.INVALID_CODE, HttpStatus.BAD_REQUEST, "Code is no longer valid.");
	}

	private ApiException invalidRefresh() {
		return new ApiException(ErrorCode.INVALID_REFRESH_TOKEN, HttpStatus.UNAUTHORIZED, "Refresh token is invalid.");
	}

	private ApiException unauthenticated() {
		return new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	public record IssuedTokens(String accessToken, int expiresInSeconds, String refreshToken, UUID refreshTokenId) {
	}

	/**
	 * photoUrl is the student's own picture path with a version, or null (no picture, or not a student). phoneRequired is kept
	 * for older pages and is always false (4 Dec: a phone is asked only at payment); hasPhone tells the web whether to ask.
	 */
	public record MeView(UUID id, String phone, String email, Instant emailVerifiedAt, String role, String status,
			String fullName, String studentCode, boolean phoneRequired, boolean hasPhone, String photoUrl) {
	}

}
