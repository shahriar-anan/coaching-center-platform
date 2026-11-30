package com.coachingcenter.api.library;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface MaterialRepository extends JpaRepository<Material, UUID> {

	Optional<Material> findByIdAndDeletedAtIsNull(UUID id);

}
