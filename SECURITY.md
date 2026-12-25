# Security

Security fixes target the latest published version. Update to the latest release before reporting a problem.

## Private reports

Use [GitHub private vulnerability reporting](https://github.com/stefankonarski/backgammon/security/advisories/new) when available. If disabled, open an issue asking for a private contact channel without including any vulnerability details.

Include the version, affected component, impact and minimal reproduction in the private report. Remove credentials, private URLs and unrelated game data. Test only on instances you control.

## Running a server

The default configuration listens on loopback. The game has no account system. Anyone who can reach the server can request engine evaluations. For internet access, use HTTPS, configure request limits and monitor CPU and memory. Keep the operating system, container images and dependencies up to date.

The browser stores game history and training results locally. Board positions travel to the server for computer decisions and analysis. Server errors may include position IDs. Review infrastructure logging and retention before sharing a deployment.
