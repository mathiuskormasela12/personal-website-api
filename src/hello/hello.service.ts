import { HttpStatus, Injectable, Request } from '@nestjs/common';
import { ResponseService } from 'src/response/response.service';

@Injectable()
export class HelloService {
	constructor(private readonly responseService: ResponseService) {}

	public getHello(@Request() req: Request) {
		return this.responseService.responseGenerator(
			req,
			HttpStatus.OK,
			true,
			'Hello World!',
		);
	}
}
