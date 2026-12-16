function startup_project()
% Adds the project paths and loads the shared design tokens for figures.
root = fileparts(mfilename("fullpath"));
addpath(root, fullfile(root, "experiments"), fullfile(root, "tests"));
tok = jsondecode(fileread(fullfile(root, "..", "brand", "tokens.json")));
setappdata(groot, "rdgTokens", tok);
set(groot, "defaultFigureColor", tok.color.surface0, ...
    "defaultAxesColor", tok.color.surface1, ...
    "defaultAxesXColor", tok.color.ink2, "defaultAxesYColor", tok.color.ink2, ...
    "defaultTextColor", tok.color.ink1, "defaultAxesFontSize", 12);
fprintf("Radar DG project ready (MATLAB %s).\n", version("-release"));
end
