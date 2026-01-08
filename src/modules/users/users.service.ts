import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/common';
import { User, UserRole } from '@app/common/prisma';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
    constructor(private readonly prisma: PrismaService) { }

    async create(createUserDto: CreateUserDto): Promise<User> {
        return this.prisma.user.create({
            data: {
                ...createUserDto,
                role: UserRole.USER,
                isActive: true,
            },
        });
    }

    async findAll(): Promise<User[]> {
        return this.prisma.user.findMany();
    }

    async findById(id: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { id } });
    }

    async findByEmail(email: string): Promise<User | null> {
        return this.prisma.user.findUnique({
            where: { email: email.toLowerCase() },
        });
    }

    async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
        // Check if user exists first or just update
        try {
            return await this.prisma.user.update({
                where: { id },
                data: updateUserDto,
            });
        } catch (error) {
            // Handle P2025 Record to update not found
            throw new NotFoundException('User not found');
        }
    }

    async remove(id: string): Promise<void> {
        try {
            await this.prisma.user.delete({ where: { id } });
        } catch (error) {
            throw new NotFoundException('User not found');
        }
    }
}
