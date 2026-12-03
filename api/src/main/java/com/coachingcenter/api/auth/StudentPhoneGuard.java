package com.coachingcenter.api.auth;

import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.users.User;
import com.coachingcenter.api.users.UserRepository;

/**
 * The mobile number a payment is sent with. Decided 4 Dec: a student can start exams without a phone, and is asked for one
 * only when paying, because the payment gateway needs it.
 */
@Component
public class StudentPhoneGuard {

	private final UserRepository users;

	public StudentPhoneGuard(UserRepository users) {
		this.users = users;
	}

	/**
	 * The phone a payment uses. An account that has a phone uses it and ignores {@code provided}. Otherwise {@code provided}
	 * is required, checked, refused when another account has it, and saved to the account. Runs in its own transaction, so
	 * the phone stays saved even if the payment then fails; that is intended.
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public String phoneForPayment(UUID userId, String provided) {
		User user = users.findByIdAndDeletedAtIsNull(userId)
			.orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED,
					"Authentication is required."));
		if (user.getPhone() != null && !user.getPhone().isBlank()) {
			return user.getPhone();
		}
		if (provided == null || provided.isBlank()) {
			throw new ApiException(ErrorCode.PHONE_REQUIRED, HttpStatus.FORBIDDEN, "Enter your mobile number to pay.");
		}
		String normalizedPhone = PhoneNumbers.normalize(provided);
		if (users.findByPhoneAndDeletedAtIsNull(normalizedPhone).isPresent()) {
			throw duplicate();
		}
		user.setPhone(normalizedPhone);
		try {
			users.saveAndFlush(user);
		}
		catch (DataIntegrityViolationException exception) {
			throw duplicate();
		}
		return normalizedPhone;
	}

	private static ApiException duplicate() {
		return new ApiException(ErrorCode.DUPLICATE_PHONE, HttpStatus.CONFLICT, "Phone number is already in use.");
	}

}
