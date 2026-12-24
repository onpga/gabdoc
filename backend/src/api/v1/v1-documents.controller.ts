import {
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser, AuthUser } from '../../auth/current-user.decorator';
import { DocumentsService } from '../../documents/documents.service';

@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class V1DocumentsController {
  constructor(private documents: DocumentsService) {}

  @Get('patient/documents')
  patientDocs(@CurrentUser() user: AuthUser) {
    return this.documents.listPatientSeed(user);
  }

  @Get('appointments/:appointmentId/documents')
  list(
    @CurrentUser() user: AuthUser,
    @Param('appointmentId') appointmentId: string,
  ) {
    return this.documents.listForAppointment(user, appointmentId);
  }

  @Post('appointments/:appointmentId/documents')
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser() user: AuthUser,
    @Param('appointmentId') appointmentId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.documents.upload(user, appointmentId, file);
  }

  @Get('documents/:id/download')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { doc, stream } = await this.documents.download(user, id);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.fileName.replace(/"/g, '')}"`,
    );
    stream.pipe(res);
  }
}