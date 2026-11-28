# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords, email addresses, system
  serial numbers and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Sensitive data handled

- The Carrier account **email and password** are stored by Gladys as
  integration configuration (the password as a `secret` field, never sent back
  to the browser). The integration only sends them to Carrier's sign-in
  endpoint, over HTTPS.
- The Carrier **access and refresh tokens** live in memory only: nothing is
  written to `/data` or anywhere else, and a restart signs in again.
- Neither the password nor the tokens are ever logged.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
the Carrier cloud and apps, and the thermostats and HVAC equipment the
integration talks to — report those to Carrier.
