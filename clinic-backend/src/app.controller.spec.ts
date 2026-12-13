import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return the CliniQ public status page', () => {
      const html = appController.getStatusPage();
      expect(html).toContain('<title>CliniQ | Backend API</title>');
      expect(html).toContain('HTTP application responding');
      expect(html).toContain('does not perform a database health check');
    });
  });
});
