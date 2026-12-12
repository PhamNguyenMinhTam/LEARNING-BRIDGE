# Local frontend demo

Run from the repository root with Node.js 24 and a local MySQL 8 instance that supports TLS. The setup defaults to MySQL port 3317 and app port 3000. Use LOCAL_DEMO_MYSQL_PORT and LOCAL_DEMO_APP_PORT to select alternatives. For an administrator other than root, set LOCAL_DEMO_MYSQL_ADMIN and supply LOCAL_DEMO_MYSQL_ADMIN_PASSWORD privately before setup.

```sh
node scripts/setup-local-demo.js --confirm-demo
node --env-file=.local-demo/demo.env server/server.js
```

Run setup once. It refuses production, an existing demo directory, or a database/account collision. The dedicated database is learning_bridge_frontend_demo. A least-privilege local MySQL user, random demo passwords, a local server configuration, and synthetic PDF storage are created for it. The demo runtime uses TLS for the dedicated loopback database with its local self-signed certificate. The app listens only on 127.0.0.1. Keep .local-demo ignored and use the generated .local-demo/demo-access.txt to sign in. Pilot collection is disabled.

## Test paths

- Learner opens / and searches for a published guide. The first lesson includes a controlled synthetic PDF and self-check. The feedback form submits to the real API.
- Instructor signs in at /auth/login.html and opens /instructor/dashboard.html. Create a draft or revise a returned guide. Save each section separately and use owner preview to check readiness and submit. A second instructor account has a separate draft.
- Admin signs in and opens /admin/dashboard.html. The review queue includes a pending guide. Request changes or approve a complete guide after checking the required attestations. Verify public visibility, resolve a learner report, and inspect pilot aggregates without enabling collection.

Use separate browser profiles or private windows when using concurrent roles. The login name field follows the backend contract. Demo setup does not deploy the application.

The learner [experience controls](learner-experience.md) let testers compare Bri's motion, independent music and effects, mute, and reduced motion without affecting the other roles.
