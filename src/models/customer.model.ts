import { BaseModel } from "./base.model";

export interface Customer {
  id: string;
  email: string;
  full_name: string;
  role: string;
  phone?: string;
  address_line?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
  created_at: string;
}

export class CustomerModel extends BaseModel<Customer> {
  constructor() {
    super("profile");
  }

  // Password hashes never leave the database
  override async findAll(filters: Record<string, any> = {}, page = 1, limit = 20) {
    const where = this.parseFilters(filters);
    delete where.password;

    const [data, total] = await Promise.all([
      this.prisma.profile.findMany({ where, skip: (page - 1) * limit, take: limit, omit: { password: true } }),
      this.prisma.profile.count({ where }),
    ]);

    return { data: this.toSnakeCase(data) as Customer[], total };
  }
}
