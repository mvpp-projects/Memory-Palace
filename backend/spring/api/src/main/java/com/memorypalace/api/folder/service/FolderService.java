package com.memorypalace.api.folder.service;

import com.memorypalace.api.file.repository.StoredFileRepository;
import com.memorypalace.api.folder.entity.Folder;
import com.memorypalace.api.folder.repository.FolderRepository;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class FolderService {
    private final FolderRepository folders;
    private final StoredFileRepository files;
    private final UserAccountRepository users;

    public FolderService(FolderRepository folders, StoredFileRepository files, UserAccountRepository users) {
        this.folders = folders; this.files = files; this.users = users;
    }

    @Transactional(readOnly = true)
    public List<Folder> list(String email) { return folders.findByOwner_IdAndDeletedAtIsNullOrderByName(owner(email).getId()); }

    public Folder create(String email, String name, Long parentId) {
        UserAccount owner = owner(email);
        Folder parent = parentId == null ? null : getFolder(parentId, owner.getId());
        return folders.save(new Folder(owner, parent, name.trim()));
    }

    public Folder update(String email, Long id, String name, Long parentId) {
        Long ownerId = owner(email).getId();
        Folder folder = getFolder(id, ownerId);
        if (name != null && !name.isBlank()) folder.rename(name.trim());
        return folder;
    }

    public Folder move(String email, Long id, Long parentId) {
        Long ownerId = owner(email).getId();
        Folder folder = getFolder(id, ownerId);
        Folder parent = parentId == null ? null : getFolder(parentId, ownerId);
        if (parent != null) {
            if (parent.getId().equals(id)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A folder cannot be its own parent");
            Folder cursor = parent;
            while (cursor != null) {
                if (cursor.getId().equals(id)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Moving this folder would create a cycle");
                cursor = cursor.getParent();
            }
        }
        folder.moveTo(parent);
        return folder;
    }

    public void delete(String email, Long id) {
        Long ownerId = owner(email).getId();
        Folder folder = getFolder(id, ownerId);
        if (folders.countByParent_IdAndDeletedAtIsNull(id) > 0 || files.countByFolder_IdAndDeletedAtIsNull(id) > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Move or delete the folder contents before deleting this folder");
        }
        folder.softDelete();
    }

    public UserAccount owner(String email) {
        return users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    public Folder getFolder(Long id, Long ownerId) {
        return folders.findByIdAndOwner_IdAndDeletedAtIsNull(id, ownerId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Folder not found"));
    }
}
