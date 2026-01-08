import { Module } from '@nestjs/common';
import { EmailWorkerService } from './email-worker.service';
import { SmsWorkerService } from './sms-worker.service';
import { PushWorkerService } from './push-worker.service';
import { WebhookWorkerService } from './webhook-worker.service';

@Module({
    providers: [
        EmailWorkerService,
        SmsWorkerService,
        PushWorkerService,
        WebhookWorkerService,
    ],
    exports: [
        EmailWorkerService,
        SmsWorkerService,
        PushWorkerService,
        WebhookWorkerService,
    ],
})
export class WorkersModule { }
