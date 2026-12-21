import { describe,it,expect } from 'vitest'
import { rifleSchema, fclassSchema } from '../schemas/backup'
describe('backup row validation',()=>{it('accepts rifle',()=>expect(rifleSchema.safeParse({id:'1',name:'Rifle',calibre:'308',activeBarrelId:'b',expectedBarrelLife:2500,cleaningInterval:150,createdAt:'2026-01-01',updatedAt:'2026-01-01'}).success).toBe(true));it('rejects bad F-Class',()=>expect(fclassSchema.safeParse({id:'bad'}).success).toBe(false))})
