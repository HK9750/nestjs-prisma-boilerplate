import { Exclude, Expose } from 'class-transformer';
import type { User, UserRole } from '@app/common/prisma';

@Exclude()
export class UserResponseDto {
    @Expose()
    id: string;

    @Expose()
    email: string;

    @Expose()
    role: UserRole;

    @Expose()
    isActive: boolean;

    @Expose()
    createdAt: Date;

    @Expose()
    updatedAt: Date;

    constructor(user: User) {
        Object.assign(this, user);
    }
}
