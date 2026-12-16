classdef TestPhysics < matlab.unittest.TestCase
    methods (Test)
        function clearWeatherIsFull(tc)
            r = rdg.linkBudget(0);
            tc.verifyEqual([r.radar r.lidar], [150 150], "AbsTol", 1e-9);
        end
        function rain25MatchesPython(tc)
            ref = jsondecode(fileread(fullfile("..","results","rain_range.json")));
            r = rdg.linkBudget(25);
            tc.verifyEqual(r.radar, ref.(rdgKey(ref)).radar_m, "AbsTol", 0.2);
            tc.verifyEqual(r.lidar, ref.(rdgKey(ref)).lidar_m_win3dB, "AbsTol", 0.2);
        end
        function radarBeatsLidarInRain(tc)
            for R = [5 10 25 50 100]
                r = rdg.linkBudget(R); tc.verifyGreaterThan(r.radar, r.lidar);
            end
        end
        function ituCoefficients(tc)
            tc.verifyEqual(1.132*25^0.7177, 11.41, "AbsTol", 0.05);
        end
        function brakingLongerWhenWet(tc)
            a = rdg.aeb("car", 90, 0, 200); b = rdg.aeb("car", 90, 25, 200);
            tc.verifyGreaterThan(b.stop, a.stop);
        end
        function trainNeedsHundredsOfMetres(tc)
            o = rdg.aeb("train", 100, 0, 0); tc.verifyGreaterThan(o.stop, 300);
        end
    end
end

function k = rdgKey(ref)
% jsondecode renames the key "25" (e.g. x25); find it
f = fieldnames(ref); k = f{endsWith(f, "25") & ~endsWith(f, "2_5")};
end
