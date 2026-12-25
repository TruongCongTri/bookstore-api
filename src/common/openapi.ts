import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  getSchemaPath,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { PageMetaDto } from './page.dto';
import { FieldErrorDto, ProblemDto } from './problem.dto';

/**
 * The OpenAPI 3.0 document of the app's routes: the contract with the web. Outside production /docs serves it, and
 * `npm run openapi` writes it to openapi.json. Each operation's errors are problem documents. The DTOs are described by
 * the @nestjs/swagger plugin, which `nest build` runs (nest-cli.json), so a document built without it, under Jest or
 * ts-node, lists the routes and schemas without their fields.
 */
export function openApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Bookstore API')
    .setDescription(
      'The storefront under /v1/store, the staff under /v1/admin, and the payment providers under /v1/webhooks.',
    )
    .setVersion('1')
    .addGlobalResponse({
      status: 'default',
      description: 'An error, as an RFC 9457 problem document',
      content: {
        'application/problem+json': {
          schema: { $ref: getSchemaPath(ProblemDto) },
        },
      },
    })
    .build();
  return SwaggerModule.createDocument(app, config, {
    extraModels: [ProblemDto, FieldErrorDto, PageMetaDto],
  });
}
