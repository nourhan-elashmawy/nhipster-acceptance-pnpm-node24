import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../domain/user.entity';
import { UserController } from '../web/rest/user.controller';
import { ManagementController } from '../web/rest/management.controller';
import { UserService } from '../service/user.service';
import { LoginIdentifierService } from '../service/login-identifier.service';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [UserController, ManagementController],
  providers: [UserService, LoginIdentifierService],
  exports: [UserService, LoginIdentifierService],
})
export class UserModule {}
