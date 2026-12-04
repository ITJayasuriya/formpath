---
"@formpath-internal/react": minor
---

Add experimental executeSubmission for one bounded adapter call with an explicit
finite timeout. Transport throws, rejections and deadlines return unknown without
changing attempt identity or retrying. Keep pure lifecycle resolution in core and
write-ahead persistence in the consumer.
