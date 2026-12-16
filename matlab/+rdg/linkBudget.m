function r = linkBudget(rain, fogVisibility_m)
% First-order range of radar, LiDAR and camera for a pedestrian (150 m in clear weather).
% Same model as scripts/sensor_weather.py and docs/assets/js/physics.js.
arguments
    rain (1,1) double {mustBeNonnegative} = 0          % mm/h
    fogVisibility_m (1,1) double {mustBePositive} = 1e4 % m (>= 10 km means no fog)
end
Z0 = 150;
gR = 1.132 * rain^0.7177 * (rain > 0);                 % ITU-R P.838-3, 77 GHz, dB/km
gL = 35 * (rain/25)^0.6 * (rain > 0);                  % 905 nm, anchored at 25 mm/h
if fogVisibility_m < 1e4, gL = gL + kimDbPerKm(fogVisibility_m); end
win = 3 * (1 - exp(-rain/10));                         % water film on the window, dB
r.radar = solveRange(@(z) 40*log10(Z0./z) - 2*gR*z/1000, Z0);
r.lidar = solveRange(@(z) 20*log10(Z0./z) - 2*gL*z/1000 - win, Z0);
Vr = 12 * max(rain, eps)^-0.6 * 1000 * (rain > 0) + 1e9 * (rain == 0);
Veff = 1 / (1/fogVisibility_m + 1/Vr);
r.camera = min(Z0, 0.6*Veff) * (1 - 0.5*min(rain/40, 1)); % illustrative contrast loss
end

function z = solveRange(f, z0)
if f(z0) >= 0, z = z0; return; end
z = fzero(f, [1e-3 z0]);
end

function a = kimDbPerKm(Vm)
V = Vm/1000;
if V > 50, q = 1.6; elseif V > 6, q = 1.3; elseif V > 1, q = 0.16*V + 0.34; elseif V > 0.5, q = V - 0.5; else, q = 0; end
a = 4.343 * (3.912/V) * (0.905/0.55)^(-q);
end
