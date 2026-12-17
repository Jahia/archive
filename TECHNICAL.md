# Archive Content Extension - Technical Documentation

## System Requirements

- **Jahia DX**: 8.2.0.0 or higher
- **Java**: 11+
- **Node.js**: 22 (for development; the Maven build pins v22.21.0)
- **Maven**: 3.6+ (for building)

## Installation

### 1. Build from Source

```bash
# Clone or navigate to the module directory
cd /path/to/archive

# Install Node dependencies
npm install

# Build frontend assets
npm run webpack

# Build the complete module
mvn clean install

# Output: target/archive-1.0-SNAPSHOT.jar
```

### 2. Deploy to Jahia

**Option A: Manual Deployment**
```bash
# Copy JAR to Jahia modules directory
cp target/archive-*.jar $JAHIA_HOME/digital-factory-data/modules/
```

**Option B: Maven Deploy**
```bash
mvn jahia:deploy
```

**Option C: Jahia Module Manager**
1. Access Jahia Administration → Server Settings → Modules
2. Click "Upload Module"
3. Select the JAR file
4. Click "Install"

### 3. Verify Installation

1. Log into Jahia as administrator
2. Navigate to Content Editor
3. Right-click any unpublished content or content folder in jContent
4. Confirm "Archive Content" appears (also in the row's menu, the left tree, and the bar shown when several items are ticked)

## Configuration

### Permission Configuration

The module defines three permissions in [permissions.xml](src/main/import/permissions.xml):

1. **archiveContent**: Archive unpublished content
2. **unarchiveContent**: Restore archived content (future feature)
3. **manageArchive**: Manage archive settings

#### Assign to Roles

Default role mappings in [roles.xml](src/main/import/roles.xml):

- **editor-in-chief**: archiveContent, unarchiveContent
- **editor**: archiveContent
- **site-administrator**: all archive permissions

#### Custom Role Assignment

Add archive permissions to custom roles:

```xml
<your-custom-role jcr:primaryType="jnt:role"
                   j:permissionNames="archiveContent"
/>
```

### Archive Folder Configuration

**Default Location**: `/<siteKey>/contents/archive`

**To Change**:

Edit [archiveUtils.ts](src/javascript/ArchiveContent/utils/archiveUtils.ts):

```ts
export const ARCHIVE_FOLDER_NAME = "your-custom-name";
```

**Important**: Change before first use. Existing archives won't migrate automatically.

### Read-Only Enforcement

Archiving locks the node, and that lock is what stops it being edited in place. The
`jmix:archived` mixin is a marker you can additionally build ACLs on:

**Example ACL Rule** (apply to `jnt:archiveContentFolder`):

```xml
<archive jcr:primaryType="jnt:archiveContentFolder">
    <j:acl jcr:primaryType="jnt:acl">
        <GRANT_r_editor jcr:primaryType="jnt:ace"
                        j:principal="g:editors"
                        j:privileges="jcr:read"
                        j:roleGroup="true"
        />
        <DENY_jcr_write_editor jcr:primaryType="jnt:ace"
                               j:principal="g:editors"
                               j:privileges="jcr:write jcr:modifyProperties jcr:removeNode"
                               j:roleGroup="true"
        />
    </j:acl>
</archive>
```

This grants read but denies write/modify/delete to editors. Administrators retain full access.

## GraphQL API Reference

### Queries

#### GET_NODE_INFO
Fetches node information. It does **not** carry publication status: that is per language and per
node of the subtree, see `ArchivePublicationOfSubtree` below.

**Variables:**
- `path` (String!): JCR path of the node
- `language` (String): content language, so `displayName` is the title and not the node name

**Returns:**
- uuid, path, name, displayName
- primaryNodeType, mixinTypes
- parent reference
- archived flag

#### GET_SITE_LANGUAGES
Lists the languages of the site owning a node - the set a publication check must cover.

**Variables:**
- `path` (String!): JCR path of the node

**Returns:**
- the site's `j:languages` values

#### ArchivePublicationOfSubtree
Built by `ArchiveService.getPublishedLanguages`: one request returning, for the node and each of its
descendants (`jnt:content`, `jnt:contentFolder`, `jnt:page`), its own status in each site language
(`aggregatedPublicationInfo(language, subNodes: false)`, one alias per language). A language is
"published" when any node of the subtree is `PUBLISHED` or `MODIFIED` in it; a missing status
blocks the archive rather than being treated as "not published".

Not `subNodes: true`: that aggregate answers what remains to publish, so one draft child outweighs
a published one and a folder holding both reads `NOT_PUBLISHED` (verified on jContent 3.8.1).

**Variables:**
- `path` (String!): JCR path of the node
- `l0`, `l1`... (String!): the site languages

**Returns:**
- the languages with live content in the subtree

#### CHECK_ARCHIVE_FOLDER
Checks if the archive folder exists.

**Variables:**
- `path` (String!): Archive folder path

**Returns:**
- uuid, path if exists; null otherwise

#### GET_CURRENT_USER
Gets current user information for metadata.

**Returns:**
- name, path, node.uuid

### Mutations

#### CREATE_ARCHIVE_FOLDER
Creates the archive root folder.

**Variables:**
- `parentPath` (String!): Parent path (e.g., `/mysite/contents`)
- `name` (String!): Folder name (e.g., `archive`)
- `primaryNodeType` (String!): `jnt:archiveContentFolder`

**Returns:**
- uuid, path of created folder

#### buildSetArchiveMetadataMutation(n)
Adds the `jmix:archived` mixin **and** every property it declares mandatory to n nodes, in one
request: one `mutateNode` alias per node (`n0`, `n1`...), addressed by uuid. For a content folder the
set is the folder and its items: every content folder inside it and every node directly in one of
them (`ArchiveService.getFolderItems`), each with its own `originalPath` and `originalParentId`. The
locks (`buildLockMutation`) and the rollback (`buildRemoveArchiveMetadataMutation`) take the same set.

These must stay in a single mutation. Split across two requests they are two JCR saves, and a
failure in between leaves the node carrying the mixin with none of its mandatory properties -
a state neither the Archive action (hidden on `jmix:archived`) nor the Restore action (needs
`originalParentId`) can undo.

**Variables:** shared, then `<name><i>` per node
- `id<i>` (String!): Node uuid
- `archived` (String!): `"true"`, written as BOOLEAN
- `archivedAt` (String!): ISO date string, written as DATE
- `archivedBy` (String!): User UUID, written as WEAKREFERENCE
- `originalPath` (String!): Original JCR path
- `originalParentId` (String!): Parent UUID

#### buildRemoveArchiveMetadataMutation(n)
Removes the mixin and its properties together from n nodes. Used to finish a restore (the node and
every archived item inside it, `ArchiveService.getArchivedSubtree`), and to undo an archive that
failed after the marker was applied.

**Variables:**
- `id<i>` (String!): Node uuid

#### Restore target
`ArchiveService.resolveRestoreTarget`: the original parent, found by `originalParentId`, when it
still exists outside the archive; otherwise the parent of `originalPath` (an item of an archived
folder, whose folder is in the archive). If that path is gone and lies under the site's `contents`,
the missing content folders are listed and created first (`CREATE_CONTENT_FOLDER`); elsewhere the
editor picks a location.

#### MOVE_NODE
Moves node to archive destination.

**Variables:**
- `pathOrId` (String!): Node UUID or path
- `destParentPath` (String!): Destination parent path
- `newName` (String): Optional new name (for collision handling)

**Returns:**
- uuid, path, name of moved node

## jContent integration

### Where the actions appear

`archiveContent` is registered on `contentItemActions`, `contentItemContextActions`,
`accordionContentActions` and `selectedContentActions`; `restoreArchive` on the first three and on
the Archive Manager's own context menu. Never on the legacy `contentActions` target, which reaches a
different set of menus depending on the jContent version and never the selection bar. The selection
bar hands an action `paths` when several items are ticked and `path` for one; `useNodeChecks` over
several paths passes only when every node passes.

Where its checks fail, an action hides itself through jContent's render prop
(`<Render isVisible={false}/>`), never by returning `null`. A jContent menu shows its items once none
is loading, and an item that rendered `Loading` and then nothing stays loading for good: in 1.2.0 and
1.2.1 every right-click and row menu stayed on grey placeholders wherever an archive action was
hidden. `actionsInMenus.spec.ts` holds the rule (`yarn test`).

### Dialogs and notifications

Dialogs are Moonstone `Modal`s opened with jContent's component renderer
(`ComponentRendererContext`, `render`/`destroy`): a menu unmounts its items on click, and a dialog
rendered by the action would close with it. Rendered there, a dialog sits inside jContent's tree and
uses its translations, Apollo client and store with no provider of its own. Messages go through
`useNotifications` from `@jahia/react-material`, which the host shares (3.0.5 since jContent 3.6) and
the webpack config consumes as a singleton with `import: false`; jContent 3.8 has no
`window.jahia.toastDispatcher`, kept only as a fallback.

### Archive Manager table

`ArchivedNodesQueryHandler` delegates to jContent's own content-folders handler, read from the
registry (`accordionItem` `content-folders`) when the table queries, and adds one fragment
(`ArchiveFields`: original path, archive date, archiving user) spread into jContent's `...node`
placeholder. jContent's side panel takes its node from the table rows, and its Preview tab needs
`isPage`, `isContent`, `hasCmView`, `displayableNode`, `jView` and `pageAncestors`: a query of the
module's own missed them and left the preview blank without an error. jContent's handler carries
whatever its panel needs, on every version. A jContent without that handler gets the former query
back, with no extra fragment (a fragment the query never spreads is a GraphQL error).

The table's `typeFilter` is `jmix:archived`, `jnt:content` and `jnt:contentFolder`: the archived items
of a month folder, and the content of an archived folder once opened in the tree, where
`jnt:contentFolder` is openable. Dates are formatted with `Intl` in jContent's UI language
(`toLanguageTag` turns Jahia's `zh_CN` into `zh-CN` first): the cell shows the day, its tooltip the
full date and time.

Column widths are fixed in pixels, like jContent's own (`publicationStatus` 15, `selection` 56,
`name` 300, `visibleActions` 60). The archive columns add up to 740 px (Type 120, Created 125,
Original Location 200, Archived Date 160, Archived By 135: each header and its sort arrow on one
line in English and French), so the table fits the 1176 px that a
1280 px window leaves with jContent's navigation closed. A value longer than its column (a path, a
long type name) is cut, and the cell's tooltip holds it whole. With the navigation open the table
scrolls sideways, as jContent's own table does.

## Front-end code

The code is TypeScript with `strict: true`; Babel strips the types in the webpack build and
`yarn typecheck` checks them. What the code relies on and no type says:

- **The site, language and UI language come from jContent's store** (`jahia.reduxStore`).
  `contextJsParameters.siteKey` is the site the server resolved for the request, `systemsite`
  wherever sites share a server name.
- **`descendants` stops at 5000 nodes** while still answering `hasNextPage: false`. A folder or a
  subtree whose `nodesCount` is below its `totalCount` is refused (`tooLarge`), because a truncated
  list could hide a published item.
- **Jahia locks are not deep**: the items of an archived folder are locked one by one, in the same
  request as the folder.
- **The archive re-checks the publication** before it writes, rather than trusting the dialog: the
  service is reachable without it.
- **A multiple selection is archived one item at a time**: two archives at once would race to create
  the year and month folders.
- **A restore unlocks the archived subtree first**: a locked node cannot be moved out of the archive.
  A failed move locks it again.

### GraphQL

Every operation with a fixed shape is written with `graphql()` of gql.tada and typed from
`schema.graphql`; `executeGraphQL` prints it and posts it to `/modules/graphql` under the context
path. Four operations are built at run time and stay strings with their result types written by
hand: the publication check (one `aggregatedPublicationInfo` alias per site language) and the set
mutations that mark, unmark, lock and unlock several nodes in one request (one `mutateNode` alias per
node: one request is one JCR save, so the set changes whole or not at all). The shared fragments are
declared `@_unmask`, so the code reads their fields where the query spreads them.

The Archive Manager fragment (`ArchiveFields`) is spread into the `...node` placeholder of
jContent's own query, whose operation declares `$displayLanguage`; a query that never spreads it
would fail, so the fallback query of an older jContent carries the fields itself.

### Types of what the host provides

`@jahia/react-material` and `@jahia/jcontent` are not installed: jContent shares them at run time.
`globals.d.ts` types the few functions the module uses from them, and the globals it reads
(`jahia`, `contextJsParameters`, `CE_API`). The type file that `@jahia/data-helper` 1.0.12 ships for
`useNodeChecks` exports nothing, so `data-helper.d.ts` declares the hook.

### Lint and format

`yarn lint` runs oxlint with the shared rules of `Jahia/jahia-dev` v1.1.0, loaded and checked by its
sha256 from `oxlint.config.mts`, and the rules the SonarQube check of pull requests fails on: S3776
(`sonarjs/cognitive-complexity`), S3358, S4624, S5852, S5869, S5850 through `eslint-plugin-sonarjs`,
and S7781, S7758, S7780, S7755, S7763, S7778, S7776, S7764, S6479, S6819, S6845 and S6847 as native
oxlint rules. A sonarjs rule that needs type information, such as S2871 (`sort()` without a compare
function), does not run under oxlint: `sonar-gate` reports it before the push. dprint formats the files a change adds or modifies, with the shared `dprint.json` of
`Jahia/jahia-dev` v1.1.0; untouched files keep their format.

## Database Schema

### Node Types

#### jnt:archiveContentFolder

```cnd
[jnt:archiveContentFolder] > jnt:contentFolder, 
                              jmix:droppableContent, 
                              jmix:nolive, 
                              jmix:visibleInContentTree
```

**Purpose**: Root archive folder.

**Mixins**:
- `jmix:droppableContent`: Accept dropped content
- `jmix:nolive`: Never published
- `jmix:visibleInContentTree`: Visible in navigation

#### jmix:archived

```cnd
[jmix:archived] mixin
 - archived (boolean) = true mandatory autocreated indexed=no
 - archivedAt (date) mandatory autocreated indexed=no
 - archivedBy (weakreference) mandatory < 'jnt:user' indexed=no
 - originalPath (string) mandatory indexed=yes
 - originalParentId (string) mandatory indexed=no
```

**Purpose**: Mark content as archived with metadata.

**Properties**:
- `archived`: Always true, indicates archived status
- `archivedAt`: Archive timestamp (ISO 8601)
- `archivedBy`: Weak reference to `jnt:user`
- `originalPath`: Full JCR path before move (indexed for search)
- `originalParentId`: Parent UUID for restoration

### Indexing

Only `originalPath` is indexed to enable search queries like:

```graphql
query FindArchivedByOriginalPath($originalPath: String!) {
  jcr {
    nodesByQuery(
      query: "SELECT * FROM [jmix:archived] WHERE [originalPath] = $originalPath"
    ) {
      nodes {
        uuid
        path
        archivedAt: property(name: "archivedAt") { value }
      }
    }
  }
}
```

## Operation Modes

### Production Mode

- Debug logging disabled
- Minified JavaScript bundles
- Error details logged to console only (not shown to users)

**Build:**
```bash
NODE_ENV=production npm run webpack
mvn clean install -Pproduction
```

### Development Mode

- Debug logging enabled (`debugLog` outputs to console)
- Source maps included
- Detailed error messages

**Build:**
```bash
NODE_ENV=development npm run webpack
mvn clean install
```

## Monitoring & Logging

### Client-Side Logs

All extension logs use `[ArchiveContent]` prefix:

```javascript
console.debug('[ArchiveContent] Fetching node info for:', path);
console.error('[ArchiveContent] Archive operation failed:', error);
```

**Search logs:**
```javascript
// Browser console
// Filter by: /ArchiveContent/
```

### Server-Side Logs

GraphQL operations log to `jahia.log`:

```
INFO  [GraphQLServlet] - Executing query: GetNodeInfo
ERROR [GraphQLServlet] - GraphQL error: Permission denied
```

**Monitor:**
```bash
tail -f $JAHIA_HOME/tomcat/logs/jahia.log | grep -i archive
```

## Performance Considerations

### GraphQL Query Optimization

1. **Batch Reads**: Validation combines multiple checks in one query
2. **Minimal Fields**: Only fetch required node properties
3. **Caching**: Browser caches GraphQL schema

### Folder Creation

- Archive folder created once per site (first run only)
- Date folders created once per month
- Subsequent archives reuse existing folders (no redundant queries)

### Move Operations

- Uses node UUID for move (not path) - more efficient
- Name collision handling adds minimal overhead
- Mixin/property updates happen before move (single transaction)

## Troubleshooting

### Issue: "Permission denied" on archive

**Symptoms**: User clicks Archive, gets permission error

**Causes**:
1. User lacks `jcr:write` on node
2. User lacks `archiveContent` permission
3. Node is locked

**Resolution**:
```bash
# Check permissions
SELECT * FROM [jnt:user] WHERE [j:username] = 'username'

# Grant permission
# Via Jahia UI: Administration → Roles → [role] → Add "archiveContent"
```

### Issue: Archive folder not created

**Symptoms**: First archive fails with "Path not found"

**Causes**:
1. User lacks `jcr:addChildNodes` on `/<siteKey>/contents`
2. `jnt:archiveContentFolder` not registered

**Resolution**:
```bash
# Verify node type registration
SELECT * FROM [jnt:archiveContentFolder]

# Grant permission
# Via Jahia UI: Administration → Permissions → Site → [user/role] → Add "Add child nodes"
```

### Issue: Published content archived

**Symptoms**: Published content was archived (should be prevented)

**Causes**:
1. Race condition: published between validation and archive
2. Custom publication workflow not detected

**Resolution**:
- The publication check runs per site language, in both `validateArchive()` and
  `archiveNode()`; an unreadable status blocks rather than permits
- A race between validation and the archive itself is still possible - the second check
  narrows the window but does not close it
- Enforcement lives in the browser; a backend guard is the only way to close it fully

### Issue: Name collision creates infinite loop

**Symptoms**: Archive operation hangs or times out

**Causes**:
- `generateUniqueName()` not creating unique names
- Destination folder has many same-name nodes

**Resolution**:
```javascript
// Enhanced unique name generation
export const generateUniqueName = (originalName, attempt = 1) => {
    const timestamp = new Date().getTime();
    const random = Math.floor(Math.random() * 1000);
    return `${originalName}-archived-${timestamp}-${random}`;
};
```

### Issue: Archived content still editable

**Symptoms**: Users can edit archived content

**Causes**:
- ACLs not configured for `jnt:archiveContentFolder`
- User has admin role (admin overrides ACLs)

**Resolution**:
1. Apply ACL to archive folder (see "Read-Only Enforcement" section)
2. Verify user role doesn't grant `jcr:all` on archive path
3. Test with non-admin user

## Backup & Recovery

### Backup Archived Content

**Full Site Backup**:
```bash
# Jahia backup includes archive folder
$JAHIA_HOME/bin/backup.sh -full
```

**Archive Folder Only**:
```graphql
mutation ExportArchive($path: String!) {
  jcr {
    exportNode(pathOrId: $path, exportFormat: "XML") {
      output
    }
  }
}
# Variables: { "path": "/mysite/contents/archive" }
```

### Restore Archived Content

**Using the Restore Action**:

1. Select archived content in the Archive Manager (or right-click it anywhere in jContent)
2. Click "Restore Archive"
3. Content is moved back to its original location with archived mixin removed

**Manual Restoration via GraphQL** (if needed):

1. Identify archived node:
```graphql
query FindArchived($uuid: String!) {
  jcr {
    nodeById(uuid: $uuid) {
      path
      originalPath: property(name: "originalPath") { value }
      originalParentId: property(name: "originalParentId") { value }
    }
  }
}
```

2. Move back to original location:
```graphql
mutation RestoreNode($uuid: String!, $originalParentPath: String!) {
  jcr {
    moveNode(pathOrId: $uuid, destParentPathOrId: $originalParentPath) {
      path
    }
  }
}
```

3. Remove archive mixin:
```graphql
mutation RemoveMixin($path: String!) {
  jcr {
    mutateNode(pathOrId: $path) {
      removeMixins(mixins: ["jmix:archived"])
    }
  }
}
```

## Security Best Practices

1. **Least Privilege**: Only grant `archiveContent` permission to trusted roles
2. **Audit Logging**: Enable Jahia audit logs to track archive operations
3. **Archive Access**: Restrict direct access to archive folder via ACLs
4. **Review Archived Content**: Periodically review archive for sensitive data
5. **Backup Archives**: Include archive folder in regular backups

## Upgrade Path

### From 1.0 to Future Versions

**Breaking Changes**: None planned

**Data Migration**: Archive folder and node types backward-compatible

**Steps**:
1. Build new version
2. Deploy via Module Manager
3. Restart Jahia (if required)
4. Existing archived content remains intact

## API for Custom Integrations

### Programmatic Archive

```javascript
import ArchiveService from '@jahia/archive-content/services/ArchiveService';

// Validate before archive
const validation = await ArchiveService.validateArchive('/path/to/node');

if (validation.canArchive) {
    // Perform archive
    const result = await ArchiveService.archiveNode('/path/to/node');
    console.log('Archived to:', result.archivePath);
} else {
    console.warn('Cannot archive:', validation.message);
}
```

### Custom Archive Destination

Override destination logic:

```javascript
import ArchiveService from '@jahia/archive-content/services/ArchiveService';

// Custom destination based on content type
const originalEnsure = ArchiveService.ensureDateFoldersExist;
ArchiveService.ensureDateFoldersExist = async function(archiveFolderPath, date) {
    // Add content-type subfolder
    const contentType = 'news'; // Derive from node
    const typePath = `${archiveFolderPath}/${contentType}`;
    
    // Ensure type folder exists
    // ... custom logic
    
    // Then call original date folder logic
    return originalEnsure.call(this, typePath, date);
};
```

## Support & Maintenance

### Log Analysis

**Monitor archive operations:**
```bash
# Client-side errors
grep -i "ArchiveContent.*error" browser-console.log

# Server-side GraphQL errors
grep -i "archiv" $JAHIA_HOME/tomcat/logs/jahia.log | tail -50
```

**Common patterns:**
- `Permission denied` → User lacks required permissions
- `Node not found` → Invalid path or deleted content
- `Name collision` → Duplicate name in destination

### Performance Metrics

**Monitor:**
- Archive operation latency (should be < 2 seconds)
- Archive folder size (cleanup old archives if needed)
- Failed archive attempts (permission or validation issues)

**Jahia Metrics** (if enabled):
```bash
# Archive operation count
jahia.archive.operations.count

# Archive failure rate
jahia.archive.failures.rate
```

## License & Credits

**License**: MIT License - See [LICENSE](LICENSE) file for details

**Dependencies**:
- Jahia DX 8.2+ (AGPLv3)
- React 17+ (MIT)
- Moonstone UI (Jahia proprietary)
- GraphQL (Facebook - MIT)

**Authors**: [Your team/organization]

**Maintainer**: [Contact email]

---

For feature requests or bug reports, consult your Jahia support channels.
