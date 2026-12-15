# Content editor API
An admin creates a user with role content_editor, opens Edit User, and issues a token. Copy the full token immediately; it is returned once and is not stored in plaintext. Rotation replaces the prior key. Revocation or deleting the account disables its API access; role changes revoke the key. The admin panel also copies the OpenAPI URL and agent instructions, and downloads the JSON.

Import https://cardschool.co.il/api/openapi.json into a compatible agent or use the documented HTTP endpoints directly. Configure the token separately as a secret. Send Authorization: Bearer followed by the token only to CardSchool. Do not include secrets in a prompt, URL, or third-party upload request. OpenAPI describes operations, not access control; server authorization is mandatory.

Images: POST /api/media/presign with purpose, contentType, size and entityId if attaching to an existing record; POST multipart to returned upload.url with every upload.fields entry then the file, without CardSchool credentials; POST /api/media/{uploadId}/complete; use the verified uploadId or returned URL per the documented endpoint. Existing image formats and limits remain unchanged. No new env, AWS or package configuration.

The OpenAPI JSON documents request parameters, request bodies, response fields, status codes and authentication. It includes relevant existing public GET endpoints (no token required). It does not grant additional protected permissions.
