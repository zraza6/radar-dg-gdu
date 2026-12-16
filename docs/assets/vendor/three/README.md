three.js r171 (MIT, see LICENSE), vendored for the 3D scenario viewer.
Only the files the site needs. Addons import the core through a relative path
(`../../three.module.min.js`) instead of an import map. Loaded lazily by
`assets/js/viewer3d.js` when a 3D viewer comes near the screen.
