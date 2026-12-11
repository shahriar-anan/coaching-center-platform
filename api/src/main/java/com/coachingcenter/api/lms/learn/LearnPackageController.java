package com.coachingcenter.api.lms.learn;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Course packages on the website: open to everyone, as the course catalogue is. */
@RestController
public class LearnPackageController {

	private final LearnPackageService packages;

	public LearnPackageController(LearnPackageService packages) {
		this.packages = packages;
	}

	@GetMapping("/api/v1/lms/packages")
	public List<LearnPackageService.Pack> list(@RequestParam(name = "category", required = false) String category,
			@RequestParam(name = "course", required = false) String course) {
		return packages.list(category, course);
	}

	@GetMapping("/api/v1/lms/packages/{id}")
	public LearnPackageService.Pack get(@PathVariable UUID id) {
		return packages.get(id);
	}

}
