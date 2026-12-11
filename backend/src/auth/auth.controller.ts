import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestUser } from '../common/types/request-user.type';
import { AuthService } from './auth.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { loginSchema, LoginInput } from '../common/validation/schemas';
import { clientRegistrationSchema, ClientRegistrationInput, googleLoginSchema, merchantRegistrationSchema, MerchantRegistrationInput } from '../common/validation/schemas';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput) {
    return this.authService.login(body);
  }

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  register(@Body(new ZodValidationPipe(clientRegistrationSchema)) body: ClientRegistrationInput) {
    return this.authService.registerClient(body);
  }

  @Post('merchant/dossier-login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  loginMerchantDossier(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput) {
    return this.authService.loginMerchantDossier(body);
  }

  @Post('register/merchant')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  registerMerchant(@Body(new ZodValidationPipe(merchantRegistrationSchema)) body: MerchantRegistrationInput) {
    return this.authService.registerMerchant(body);
  }

  @Post('google')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  google(@Body(new ZodValidationPipe(googleLoginSchema)) body: { idToken: string }) {
    return this.authService.googleLogin(body.idToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: RequestUser) {
    return this.authService.getMe(user);
  }
}
