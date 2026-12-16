% Constant-velocity Kalman filter on radar range/range-rate; predicts time to collision.
rng(7, "twister"); dt = 0.05; T = 0:dt:6; v_ego = 90/3.6; z0 = 140;
z_true = z0 - v_ego*T;                          % closing on a stopped object
R = diag([0.3^2, 0.2^2]); meas = [z_true; -v_ego*ones(size(T))] + chol(R)'*randn(2, numel(T));
F = [1 dt; 0 1]; H = eye(2); Q = diag([0.01 0.05]);
x = [meas(1,1); meas(2,1)]; P = diag([4 4]); ttc = nan(size(T));
for k = 1:numel(T)
    x = F*x; P = F*P*F' + Q;                    % predict
    K = P*H'/(H*P*H' + R); x = x + K*(meas(:,k) - H*x); P = (eye(2) - K*H)*P;  % update
    ttc(k) = -x(1)/min(x(2), -eps);
end
r = rdg.linkBudget(25); seen = z_true <= r.radar;  % radar sees the object only inside its range
plot(T(seen), ttc(seen), "LineWidth", 2); hold on; yline(rdg.aeb("car",90,25,0).stop/v_ego, "--");
xlabel("time (s)"); ylabel("predicted time to collision (s)"); title("Radar in 25 mm/h rain");
