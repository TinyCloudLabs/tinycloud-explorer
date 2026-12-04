---
okf_version: "0.2"
---

# Files the owner adds

The owner can add files and folders with TinyDrive. They go to **My files**: the `default` space. Apps and Agents
stay read only in TinyDrive.

## Where a file is

- A file's key is its folder path and its own name, as the owner sees it: `Taxes/2026/receipt.pdf`.
  Nothing is renamed to an id. A folder is only the `/` in the keys.
- TinyDrive never overwrites. A second `receipt.pdf` in the same folder is stored as `receipt (2).pdf`.
- One file is one record, up to 90 MB. Its content type is the file's type.

## TinyDrive's own small records

TinyCloud keeps no date and no reliable size for a record, so TinyDrive writes:

- `.tinydrive/info/<the file's key>.json` for each file it adds:
  `{"v":1,"key":"Taxes/2026/receipt.pdf","name":"receipt.pdf","type":"application/pdf","size":48213,"sha256":"…","added_at":"2026-11-25T10:00:00Z"}`
- `<folder>/.keep` for a folder the owner made that is still empty.

TinyDrive hides both in its list. A file with no info record was put there by something else; it is still a file.

## For agents

- To find the owner's files: list the `default` space with your own grant. Skip keys under `.tinydrive/` and keys
  that end in `/.keep`. To know a file's size, type and date without fetching it, read its info record.
- A grant on a folder (`Taxes/`) reaches the files in it and nothing else. If the owner renames or moves a folder,
  a grant on the old path reaches nothing.
- Text, Markdown, JSON and CSV files are text you can read. A PDF, a Word file or a picture is stored as it is:
  TinyDrive does not make a text copy yet.
- Do not write under `.tinydrive/`. If you add a file for the owner, you may add its info record in the same shape.
