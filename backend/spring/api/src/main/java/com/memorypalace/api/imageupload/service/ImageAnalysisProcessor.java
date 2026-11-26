package com.memorypalace.api.imageupload.service;
import com.memorypalace.api.imageupload.component.PythonImageAnalyzer;

import org.springframework.stereotype.Service;

@Service
public class ImageAnalysisProcessor {
    private final ImageAnalysisJobs jobs;
    private final PythonImageAnalyzer python;
    public ImageAnalysisProcessor(ImageAnalysisJobs jobs, PythonImageAnalyzer python) { this.jobs = jobs; this.python = python; }
    public void process(ImageAnalysisJobs.Job job) {
        if (job == null) return;
        PythonImageAnalyzer.Result result;
        try { result = python.analyze(job.key()); }
        catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            org.slf4j.LoggerFactory.getLogger(getClass()).warn("Image analysis request failed for {}: {}", job.id(), e.toString());
            jobs.finish(job, null, null, false, "python_request_failed");
            return;
        }
        jobs.finish(job, result.raw(), result.category(), result.complete(), result.complete() ? null : "pipeline_partial_or_failed");
    }
}
