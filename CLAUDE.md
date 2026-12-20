## Rules & Token-Saving Guardrails
- **Scope:** Only read files directly relevant to the task. Avoid full-repo searches unless explicitly asked.
- **Output:** Keep responses concise. Output only changed code blocks or diffs rather than entire files.
- **Testing:** Run targeted single-file tests instead of the full test suite unless verifying a release.
- **Logs:** Pipe verbose test or build outputs through `tail -n 30` or `grep` to avoid flooding context.
- **Reads:** Read specific line ranges (`offset`/`limit`) of large files rather than full files when possible.
- **Exploration:** Delegate multi-file searches or research to a subagent to keep the main context clean.
