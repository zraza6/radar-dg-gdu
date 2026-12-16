function plan = buildfile
plan = buildplan(localfunctions);
plan("test").Dependencies = "check";
plan.DefaultTasks = "test";
end
function checkTask(~)
    issues = codeIssues("."); disp(issues.Issues);
end
function testTask(~)
    startup_project();
    results = runtests("tests", IncludeSubfolders=true); assertSuccess(results);
end
function resultsTask(~)
    startup_project(); run("experiments/tracking_ttc.m");
end
