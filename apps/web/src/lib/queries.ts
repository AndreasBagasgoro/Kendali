import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface Profile {
  userId: string
  name: string
  email: string
  timezone: string
}

export const useProfile = () => useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/users/me') })
