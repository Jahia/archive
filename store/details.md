## Archive content

1. In jContent, right-click a page, a content item or a content folder. You can also open the menu of its row or of the left tree, or tick several items and use the selection bar.
2. Click **Archive Content**.
3. The dialog checks each item and shows:
   - What will be archived, and where (`Archives/<YYYY>/<MM>`).
   - What cannot be archived, with the reason: published (and in which languages), already archived, not found.
4. Click **Archive** (or **Archive the other N items** when some are blocked), or **Cancel**.
5. One notification reports the outcome.

### Published content

If an item, or anything inside a folder, is published in any language:

- The dialog lists it as not archivable, with the languages (for example "published in FR, EN").
- The other items of the selection can still be archived.
- Unpublish it in every language listed, then archive it.

If the publication status cannot be read, the archive is blocked: the module never assumes that the content is unpublished.

### Already archived content

The Archive action is not offered on archived content, on the archive tree, on the home page of a site or on its `contents` root. If an item is archived meanwhile, the dialog lists it as already archived.

### Content folders

A content folder moves with everything it holds. Each item inside it gets its own archive marker and lock: every content folder inside it and every content directly in a folder. The sub-content of an article goes and comes back with its article. In the Archive Manager each item shows its original location, archive date and archiving user, and can be restored on its own.

## Restore archived content

1. Go to the archived content in the Archive Manager, or locate it in Content Editor.
2. Open the **Content Actions** menu.
3. Click **Restore**.
4. Review the dialog: name, current location, archive date, original location.
5. Keep the original location, or **Choose a different location** in the content picker. This is required when the original location is gone.
6. Click **Restore**. A notification gives the new location.

Restore takes one item at a time.

### Restore from an archived folder

- **One item**: it goes back to the path it had. When its original folder no longer exists, the missing content folders are created again, and the dialog lists them. Outside the content folders of the site, the editor picks a location.
- **The whole folder**: everything inside it is unlocked and unmarked. If a folder of the same name was created again meanwhile, the restored one takes a `-restored-<timestamp>` suffix.

## Archive Manager

1. Open jContent.
2. Open the **Archive Manager** accordion in the left sidebar.
3. Browse the archived content, organised by year and month.
4. Click a column header to sort by that field.
5. Click an archived item to open the side panel of jContent (**Preview**, Details, History, Usages). Read it before you decide to restore the item.
6. Right-click an item for **Preview**, **Edit**, **Export** and **Restore**.
7. Open an archived content folder in the tree to browse what it holds.

| Column | Content |
|---|---|
| **Name** | The title of the archived node |
| **Type** | The primary node type (for example Page, News, Image) |
| **Created** | The day the content was first created, kept by the move. The tooltip gives the time. |
| **Original Location** | The JCR path of the item before archiving, whole in the tooltip when cut |
| **Archived Date** | The day of the archive operation. The tooltip gives the time. |
| **Archived By** | The user who archived, as a display name. The tooltip keeps the UUID. |

Dates are shown in the language of the jContent interface.

## Where archived content goes

```text
/<siteKey>/
  └── Archives/                      (jnt:archiveContentFolder)
      └── <YYYY>/                    (jnt:contentFolder)
          └── <MM>/                  (jnt:contentFolder)
              └── [archived-content-nodes]
```

Example:

```text
/mysite/
  └── Archives/
          └── 2026/
              └── 02/
                  ├── old-news-article
                  ├── deprecated-page
                  └── obsolete-content-archived-1738704523000
```

The archive folder and the date folders are created when they are missing. On a name collision, the archived node takes an `-archived-<timestamp>` suffix.

## Read-only archives

Archived content becomes read-only in three ways:

1. **JCR lock**. Archiving locks the node, which is what stops it being edited in place. Restoring unlocks it again, and a restore that fails after unlocking locks it again. A lock that cannot be applied is reported as a warning.
2. **Archive folder**. `jmix:nolive` prevents the publication of the folder. Typical content editors have no direct access to the archive folder.
3. **Mixin marker**. `jmix:archived` can be used in Jahia permissions or rules to deny write. Administrators keep full access.

> [!NOTE]
> The lock is the enforcement. The mixin is a marker for your own permission rules. For defence in depth, configure role-based ACLs that deny write on `jmix:archived` content for non-admin roles. The module does not ship those ACLs.

## Permissions and roles

| Permission | Purpose | Required for | Default roles |
|---|---|---|---|
| `archiveContent` | Archive unpublished content | The Archive action, and the Archive Manager | editor, editor-in-chief, site-administrator |
| `unarchiveContent` | Restore archived content | The Restore action on archived content | editor-in-chief, site-administrator |
| `manageArchive` | Manage the archive folder and settings | Administrative archive operations | site-administrator |

Additional JCR permissions:

- `jcr:write` on the content node.
- `jcr:addChildNodes` on `/sites/<siteKey>/`, for the creation of the folder at the first archive.

The module provides pre-configured roles in [roles.xml](https://github.com/Jahia/archive/blob/feat/store-data/src/main/import/roles.xml):

- **editor**: `archiveContent`
- **editor-in-chief**: `archiveContent`, `unarchiveContent`
- **site-administrator**: `archiveContent`, `unarchiveContent`, `manageArchive`

## Configuration

### Archive folder name

The default name is `Archives`, which gives an archive root of `/sites/<siteKey>/Archives`.

The name is set in the source code. To change it, edit `ARCHIVE_FOLDER_NAME` in [archiveUtils.js](https://github.com/Jahia/archive/blob/feat/store-data/src/javascript/ArchiveContent/utils/archiveUtils.js#L8) and build the module again:

```javascript
export const ARCHIVE_FOLDER_NAME = 'Archives'; // Change to your preference
```

The root of the Archive Manager and the paths the Archive action is hidden on are derived from it.

## Messages and errors

Messages come from the locale files, in the language of the jContent interface. English and French are included.

- **Permission denied**, **content not found** and **content locked** each have a sentence of their own.
- For anything else, the message of the server is shown, which the editor may need to report.
- Every error is also logged to the browser console, with the `[ArchiveContent]` prefix.

### Partial outcomes

Each step after the archive marker is its own request, so the module reports what really happened:

- **The move fails**: the archive marker is removed again, and the operation reports the failure. The content stays where it was.
- **The lock fails**: the content is archived, and a warning says it stayed editable.
- **The restore fails after unlocking**: the content is locked again in the archive.
- **The restore leaves the marker**: the content is back in place, with a warning that it still shows as archived. Run Restore again to clear it.

## Troubleshooting

### Archive folder not created

- Check that the user has the `jcr:addChildNodes` permission on `/<siteKey>/`.
- Verify that the `jnt:archiveContentFolder` node type is registered.
- Check the console for GraphQL errors.

### Cannot archive (permission denied)

- Check that the user has the `archiveContent` permission, through the assigned roles.
- Verify that the user has `jcr:write` on the content node.
- Check whether the node is locked by another user.
- Verify that the user has access to the site of the content.

### Archived content still editable

- Review the Jahia ACL configuration.
- Add permission rules based on the `jmix:archived` mixin.
- Configure a role-based write denial for archived content.

### Date folders not created

- Check that the GraphQL mutations have the proper permissions.

## Known limitations

1. **Restore one at a time**. Archive takes a multiple selection, restore takes one item, and each goes back to its own location.
2. **Two folders after a partial restore**. Restoring an item first creates its folder again. The archived folder restored later comes back next to it, with a `-restored-` suffix, and is not merged into it.
3. **Manual unpublish**. Published content must be unpublished by hand before it is archived.
4. **Permission configuration**. Archived content is locked, which is what makes it read-only. Denying write on `jmix:archived` through role ACLs is an optional extra layer that the module does not ship.

## Support

- Jahia documentation: https://academy.jahia.com/
- GraphQL API: https://academy.jahia.com/documentation/developer/dx/8/extending-jahia-dx/using-graphql-api
- Console logs: look for the `[ArchiveContent]` prefix.
