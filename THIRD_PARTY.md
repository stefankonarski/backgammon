# Third-party software

| Component | Use | License and source |
| --- | --- | --- |
| [GNU Backgammon](https://www.gnu.org/software/gnubg/) | The Node.js server runs the Debian executable as a separate process. | [Debian gnubg source](https://packages.debian.org/source/bookworm/gnubg), GPL-3.0-or-later with component-specific notices in `/usr/share/doc/gnubg/copyright` |
| [Three.js](https://github.com/mrdoob/three.js) | WebGL renderer and rounded geometry, served locally | MIT, copyright Three.js authors. The build copies the license to `/three-license.txt`. |
| [DM Sans](https://github.com/googlefonts/dm-fonts) | Locally served Latin variable font from Fontsource | SIL Open Font License 1.1, copyright 2014 The DM Sans Project Authors. The build copies the license to `/dm-license.txt`. |

The public release contains application source and build instructions. The Dockerfile installs GNU Backgammon from Debian and copies the font and graphics libraries from the versions recorded in [package-lock.json](package-lock.json).

If you redistribute a built image, retain license notices and provide the corresponding source for covered components as required by their licenses. See [GPLv3 section 6](LICENSE#L245) and the copyright files under `/usr/share/doc` in the image.
