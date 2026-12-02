# Security

## What this project does and doesn't do

The helper scripts are read-only and offline: they don't write files, make network requests, run `eval`, or
execute anything they discover. They read skill metadata and project manifests, and never open `.env` files.
See the [Privacy and safety](README.md#privacy-and-safety) section.

## Reporting a vulnerability

Please **don't put exploit details in a public issue**. Use GitHub's private reporting instead:
**Security tab → "Report a vulnerability"** on this repository. If you don't see that button, open a public
issue that says only "security report, please contact me" with no details, and I'll set up a private channel.

Examples worth reporting: a way to make the scripts write or send data, read a secret, execute code from a
crafted `SKILL.md` or project file, or a way a third-party skill description could steer the recommendation
into running something without the user's approval.

I'll acknowledge reports as soon as I can and credit you in the fix unless you'd rather not be named.

## Supported versions

Only the latest release receives fixes.
