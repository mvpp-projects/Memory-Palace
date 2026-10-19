package com.memorypalace.api.imageupload.component;

import com.memorypalace.api.imageupload.service.ImageAnalysisJobs;
import com.memorypalace.api.imageupload.service.ImageAnalysisProcessor;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.scheduling.annotation.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
@ConditionalOnProperty(name="analysis.enabled", havingValue="true")
public class ImageAnalysisWorker {
    private final ImageAnalysisJobs jobs;
    private final ImageAnalysisProcessor processor;
    public ImageAnalysisWorker(ImageAnalysisJobs jobs, ImageAnalysisProcessor processor) { this.jobs = jobs; this.processor = processor; }
    @Bean("imageAnalysisScheduler")
    public ThreadPoolTaskScheduler imageAnalysisScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1); scheduler.setThreadNamePrefix("image-analysis-");
        return scheduler;
    }
    @Scheduled(fixedDelayString="${analysis.poll-ms:3000}", scheduler="imageAnalysisScheduler")
    public void processNext() {
        processor.process(jobs.claim());
    }
}
