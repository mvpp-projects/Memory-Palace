package com.memorypalace.api.imageupload.repository;
import com.memorypalace.api.imageupload.entity.ImageUpload;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface ImageUploadRepository extends JpaRepository<ImageUpload, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from ImageUpload u where u.status = 'ready' and u.analysisStatus in ('queued', 'running') and u.analysisAvailableAt <= :now order by u.analysisAvailableAt")
    List<ImageUpload> claimable(@Param("now") java.time.Instant now, org.springframework.data.domain.Pageable page);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from ImageUpload u where u.id = :id")
    Optional<ImageUpload> lockById(@Param("id") String id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from ImageUpload u where u.id = :id and u.owner.email = :email")
    Optional<ImageUpload> lockOwned(@Param("id") String id, @Param("email") String email);
    Optional<ImageUpload> findByIdAndOwner_Email(String id, String email);
    List<ImageUpload> findByOwner_EmailAndStatusOrderByCreatedAtDesc(String email, String status);
    @Query("select distinct u.categoryId from ImageUpload u where u.owner.email = :email and u.status = 'ready' order by u.categoryId")
    List<String> readyCategories(@Param("email") String email);
    boolean existsByOwner_EmailAndStatusAndCategoryId(String email, String status, String categoryId);
}
