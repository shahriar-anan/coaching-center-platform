package com.coachingcenter.api.shop.orders;

import java.util.UUID;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.shop.ShopSupport;

/** The signed-in student of a buyer route: staff get 403, no one signed in gets 401 (as the course orders). */
public final class ShopStudent {

	private ShopStudent() {
	}

	public static UUID id() {
		CurrentActor actor = ShopSupport.actor();
		if (actor == null) {
			throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
		}
		if (actor.role() != Role.STUDENT) {
			throw ShopSupport.denied();
		}
		return actor.userId();
	}

}
