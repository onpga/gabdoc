import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterPatientDto } from './dto/register-patient.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async registerPatient(dto: RegisterPatientDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) throw new ConflictException('Email déjà utilisé');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
        city: dto.city,
        role: UserRole.PATIENT,
      },
    });
    return this.tokenResponse(user.id, user.role, user.email, user.fullName);
  }

  async login(dto: LoginDto) {
    const user = dto.email
      ? await this.prisma.user.findUnique({ where: { email: dto.email } })
      : await this.prisma.user.findFirst({ where: { phone: dto.phone } });
    if (!dto.email && !dto.phone) {
      throw new UnauthorizedException('Email ou téléphone requis');
    }
    if (!user) throw new UnauthorizedException('Identifiants invalides');
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Identifiants invalides');
    return this.tokenResponse(user.id, user.role, user.email, user.fullName);
  }

  private tokenResponse(
    userId: string,
    role: UserRole,
    email: string,
    fullName: string,
  ) {
    const accessToken = this.jwt.sign({ sub: userId, role, email });
    return { accessToken, userId, role, email, fullName };
  }
}