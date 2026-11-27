import { Controller, Get, Request } from '@nestjs/common';
import { HelloService } from './hello.service';

@Controller('api/v1')
export class HelloController {
	constructor(private readonly helloService: HelloService) {}

	@Get('hello')
	public getHello(@Request() req: Request) {
		return this.helloService.getHello(req);
	}
}
