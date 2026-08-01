import { IsUUID } from 'class-validator'

export class JobIdParam {
  @IsUUID('4')
  id!: string
}
