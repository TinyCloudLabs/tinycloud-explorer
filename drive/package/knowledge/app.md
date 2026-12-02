---
okf_version: "0.2"
---

# TinyDrive

TinyDrive shows the owner's TinyCloud like a drive: spaces are drives (Apps, My files, Agents), app prefixes are
folders with friendly names, and records are files (JSON as a readable card, Markdown as text, pictures as pictures).
It also shows who has access to each folder, from the owner's list of grants.

**It reads, and it can add.** With one more approval the owner can add files and folders to My files (see
[Files the owner adds](files.md)). It never changes or deletes a record, and Apps and Agents stay read only.

## Where it lives

- Its code: `xyz.tinycloud.tinydrive/app/` in the Apps space. Open `app/index.html` to run it.
  `app/release.json` lists every file with its sha256. `app/install.json` is written last, when an install is complete.
- Its manifest: `xyz.tinycloud.tinydrive/app/manifest.json`.
- Its entry in the owner's app list: `applications/xyz.tinycloud.tinydrive` in the account space.

## Sign-in

One OpenKey approval: read (get, list, metadata) on the default, applications and agents spaces, and list on the
owner's grants. It lasts at most 8 hours and lives in the browser tab only.

To add files, a second approval, asked for when the owner first adds one: get, put, list and metadata on the default
space. No delete. Inside TinyCloud One there is no sign-in here: One hands TinyDrive the access, one drive at a time.

## For agents

To help the owner find something, read the spaces directly with your own grant; TinyDrive's names for app folders
come from `xyz.tinycloud.tinyapps.catalog/`. The files the owner added with TinyDrive are in the default space:
[Files the owner adds](files.md).
