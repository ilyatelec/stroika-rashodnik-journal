# Security hardening

- [ ] Restrict application table and RPC privileges without weakening owner RLS.
- [ ] Verify cross-user read, insert, update, and delete isolation with regression tests.
- [ ] Check whether the managed realtime schema is exposed through the public API.
- [ ] Confirm application access still works and report remaining limitations.
- [ ] Inspect frontend source and browser-delivered code for private secrets; explain storage and exposure without revealing values.