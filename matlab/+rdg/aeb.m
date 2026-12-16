function out = aeb(vehicle, speed_kmh, rain, detection_m)
% Stopping distance and outcome. Reaction times and decelerations are assumed values.
P = struct("car",[0.5 8 6 3], "truck",[0.8 6 4.5 2.5], "train",[1 1.0 0.9 0.7]);
p = P.(vehicle); v = speed_kmh/3.6; a = p(2 + (rain > 0.5));
out.stop = v*p(1) + v^2/(2*a);
out.ok = detection_m >= out.stop;
out.warning_s = detection_m / v;
db = detection_m - v*p(1);
out.impact_kmh = (~out.ok) * 3.6 * sqrt(max(0, v^2 - 2*a*max(db,0)));
end
