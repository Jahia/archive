## JCR node types

### jnt:archiveContentFolder

The primary node type of the archive root folder. Its mixins:

- `jmix:droppableContent`: allows content to be moved into it.
- `jmix:nolive`: never published to the live workspace.
- `jmix:visibleInContentTree`: visible in the content tree navigation.

### jmix:archived

The mixin applied to archived content nodes. Its properties:

| Property | Type | Content |
|---|---|---|
| `archived` | boolean, mandatory, default `true` | The archive flag |
| `archivedAt` | date, mandatory, autocreated | The archive timestamp |
| `archivedBy` | weakreference, mandatory | A reference to the user who archived |
| `originalPath` | string, mandatory, indexed | The full path before archiving |
| `originalParentId` | string, mandatory | The UUID of the parent before the move |

## Archive flow

### 1. Validation

- The node information is fetched through GraphQL.
- An already archived node is listed as already archived.
- The publication status is checked in every language of the site, for the node and everything under it. If anything in it is live, the item is listed as not archivable, with the languages it is published in.
- The confirmation dialog previews the destination path.

The subtree is checked node by node. The aggregated status of jContent answers what remains to publish, so a folder that holds one published item and one draft reads "not published". Archiving it would take the published item out from under the live workspace.

If the publication status cannot be read, because the site languages are unavailable or a language check fails, the validation blocks the archive.

### 2. Preparation

- The site key is resolved from the node path.
- The archive folder `/sites/<siteKey>/Archives` is created if it is missing.
- The date folders (`YYYY/MM`) are created if they are missing.

### 3. Archive operation

- The publication status is checked again, because this step is reachable without the dialog.
- The `jmix:archived` mixin and its properties are applied in a single request, so the node carries either the complete marker or none of it.
- The node moves to `/sites/<siteKey>/Archives/<YYYY>/<MM>/`.
- A name collision is handled with an `-archived-<timestamp>` suffix.
- The node is locked, so it is no longer editable in place.

### 4. Completion

- One notification is shown for the run: how many items were archived, and which could not be.
- The moved items are removed from the selection of jContent, and the view is refreshed.

A multiple selection runs the same operation one item at a time. Each archive may create the year and month folders, and two at once would race to create them.

## GraphQL operations

All repository operations use Jahia GraphQL queries and mutations.

### Queries

| Query | Purpose |
|---|---|
| `GET_NODE_INFO` | Fetch the node details, its title in the content language and its mixins. It does not carry the publication status. |
| `GET_SITE_LANGUAGES` | List the languages that a publication check must cover |
| `ArchivePublicationOfSubtree` | The publication status of each node, per site language, for the node and its descendants, in one request. Built in `ArchiveService.getPublishedLanguages`. |
| `CHECK_ARCHIVE_FOLDER` | Verify that the archive folder exists |
| `GET_CURRENT_USER` | Get the reference of the current user for the metadata |
| `GET_SITE_INFO` | Resolve the site key from the node path |

### Mutations

| Mutation | Purpose |
|---|---|
| `CREATE_ARCHIVE_FOLDER` | Create the archive root folder |
| `CREATE_FOLDER` | Create the intermediate date folders |
| `buildSetArchiveMetadataMutation(n)` | Add the `jmix:archived` mixin and all its properties to n nodes (an archived folder and its items) in one request |
| `buildRemoveArchiveMetadataMutation(n)` | Remove the mixin and its properties from n nodes, to finish a restore or to undo a failed archive |
| `CREATE_CONTENT_FOLDER` | Create again a content folder that a restore puts content back into |
| `MOVE_NODE` | Move the node to the archive destination |
| `buildLockMutation(n, lock)` | Apply and lift the read-only lock on n nodes |

## User interface integration

- The Archive action is registered on four jContent targets: `contentItemActions`, `contentItemContextActions`, `accordionContentActions` and `selectedContentActions`.
- The columns of the Archive Manager use `tableConfig.columns` of jContent 3.7.
- The dialogs are Moonstone `Modal` components rendered through the component renderer of jContent. The messages use the notifications of jContent.

## Extension points

### Custom archive logic

Extend `ArchiveService` to customise the behaviour:

```javascript
import ArchiveService from './services/ArchiveService';

// Override destination path logic
ArchiveService.getCustomDestination = (nodeInfo) => {
    // Custom logic here
    return customPath;
};
```

### Additional metadata

Add more properties in [mutations.js](https://github.com/Jahia/archive/blob/feat/store-data/src/javascript/ArchiveContent/graphql/mutations.js):

```graphql
setCustomProperty: setProperty(
    name: "customField", 
    value: $customValue, 
    type: STRING
) { path }
```

## Compatibility note

`@jahia/data-helper` is pinned to `~1.0.12`, the legacy `apollo-client@2.x` line. The module federation shared scope then stays compatible with the app-shell shipped in Jahia 8.2.3.x (`@apollo/client@3.5.10`). When the target Jahia has an app-shell that provides `@apollo/client@3.7+`, this pin can be lifted.

## Debug logging

`debugLog` of `archiveUtils.js` writes to the console in development mode only, with the `[ArchiveContent]` prefix. Production builds suppress the debug logs.
