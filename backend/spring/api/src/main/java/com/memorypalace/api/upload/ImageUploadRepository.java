package com.memorypalace.api.upload;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface ImageUploadRepository extends JpaRepository<ImageUpload, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from ImageUpload u where u.id = :id and u.owner.email = :email")
    Optional<ImageUpload> lockOwned(@Param("id") String id, @Param("email") String email);
    Optional<ImageUpload> findByIdAndOwner_Email(String id, String email);
    List<ImageUpload> findByOwner_EmailAndStatusAndFile_DeletedAtIsNullOrderByCreatedAtDesc(String email, String status);
}
