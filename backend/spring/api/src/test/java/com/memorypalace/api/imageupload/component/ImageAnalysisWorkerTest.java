package com.memorypalace.api.imageupload.component;

import com.memorypalace.api.imageupload.service.ImageAnalysisJobs;
import com.memorypalace.api.imageupload.service.ImageAnalysisProcessor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ImageAnalysisWorkerTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
        .withInitializer(new ConfigDataApplicationContextInitializer())
        .withBean(ImageAnalysisJobs.class, () -> mock(ImageAnalysisJobs.class))
        .withBean(ImageAnalysisProcessor.class, () -> mock(ImageAnalysisProcessor.class))
        .withUserConfiguration(ImageAnalysisWorker.class);

    @Test void applicationConfigurationStartsQueueWorkerByDefault() {
        context.run(app -> {
            assertThat(app).hasNotFailed().hasSingleBean(ImageAnalysisWorker.class);
            assertThat(app).hasBean("imageAnalysisScheduler");
        });
    }

    @Test void workerCanBeExplicitlyDisabled() {
        context.withPropertyValues("analysis.enabled=false").run(app -> {
            assertThat(app).hasNotFailed().doesNotHaveBean(ImageAnalysisWorker.class);
            assertThat(app).doesNotHaveBean("imageAnalysisScheduler");
        });
    }

    @Test void pollingProcessesTheClaimedJob() {
        var jobs = mock(ImageAnalysisJobs.class);
        var processor = mock(ImageAnalysisProcessor.class);
        var job = new ImageAnalysisJobs.Job("image", "storage-key", "lease-token");
        when(jobs.claim()).thenReturn(job);
        new ImageAnalysisWorker(jobs, processor).processNext();
        verify(processor).process(job);
    }
}
