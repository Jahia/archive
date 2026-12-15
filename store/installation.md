## Prerequisites

- Jahia 8.2.0.0 or later.
- jContent 3.7 or later for the archive-specific columns of the Archive Manager.

## Install the module

Deploy the module in one of two ways:

- Copy the JAR to `digital-factory-data/modules/`.
- Or deploy it through the module management screen of Jahia Administration.

When the module loads:

- Its custom permissions are registered automatically ([permissions.xml](https://github.com/Jahia/archive/blob/feat/store-data/src/main/import/permissions.xml)).
- Its pre-configured roles are imported ([roles.xml](https://github.com/Jahia/archive/blob/feat/store-data/src/main/import/roles.xml)).
- The UI extension registers itself.

## Before first use

The module needs no configuration file. The archive folder `/sites/<siteKey>/Archives` is created at the first archive of a site.

Check the permissions of the users who archive or restore content:

| Permission | Allows | Default roles |
|---|---|---|
| `archiveContent` | The Archive action, and the Archive Manager | editor, editor-in-chief, site-administrator |
| `unarchiveContent` | The Restore action on archived content | editor-in-chief, site-administrator |
| `manageArchive` | Administrative archive operations | site-administrator |

A user also needs these JCR permissions:

- `jcr:write` on the content node.
- `jcr:addChildNodes` on `/sites/<siteKey>/`, for the creation of the archive folder at the first archive.

The roles can be assigned to users through the administration interface of Jahia, or customised as needed.

## Build from the sources

To build the JAR yourself, run the Maven build, which also builds the frontend:

```bash
mvn clean install
```

The build needs Node.js 20, Yarn 1.22 and Maven 3.6 or later.
