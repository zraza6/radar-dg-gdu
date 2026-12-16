# MATLAB track

Same physics as `scripts/sensor_weather.py` and `docs/assets/js/physics.js`, in base MATLAB.

```matlab
cd matlab
startup_project
buildtool test                       % physics tests (base MATLAB)
run("experiments/tracking_ttc.m")    % Kalman tracking + predicted time to collision
```

Status: starter code, not yet run in MATLAB (the build machine has no MATLAB). Expected:
`rdg.linkBudget(25)` gives radar about 127.0 m and LiDAR about 64.8 m.
Planned next: simulator port, ONNX import of the web models (parity 32/32), MATLAB training,
App Designer lab, Simulink AEB.
