'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import axios from 'axios'

interface User {
  id: number
  email: string
  firstName: string
  lastName: string
  role: 'user' | 'agent' | 'admin' | 'super_admin'
  isVerified: boolean
  isApproved?: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  adminLogin: (email: string, password: string) => Promise<void>
  agentLogin: (email: string, password: string) => Promise<void>
  register: (userData: RegisterData) => Promise<void>
  agentRegister: (agentData: AgentRegisterData) => Promise<void>
  logout: () => void
  updateUser: (userData: Partial<User>) => void
}

interface RegisterData {
  email: string
  password: string
  firstName: string
  lastName: string
  phone?: string
}

interface AgentRegisterData extends RegisterData {
  companyName: string
  businessLicense: string
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  // Set up axios defaults
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
    }
  }, [])

  // Check if user is authenticated on mount
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('token')
      if (token) {
        try {
          const response = await axios.get('/api/auth/me')
          setUser(response.data.user)
        } catch (error) {
          localStorage.removeItem('token')
          delete axios.defaults.headers.common['Authorization']
        }
      }
      setLoading(false)
    }

    checkAuth()
  }, [])

  const login = async (email: string, password: string) => {
    try {
      const response = await axios.post('/api/auth/login', { email, password })
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(user)
      
      // Redirect based on role
      if (user.role === 'admin' || user.role === 'super_admin') {
        router.push('/admin/dashboard')
      } else if (user.role === 'agent') {
        router.push('/agent/dashboard')
      } else {
        router.push('/dashboard')
      }
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Login failed')
    }
  }

  const adminLogin = async (email: string, password: string) => {
    try {
      const response = await axios.post('/api/auth/admin-login', { email, password })
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(user)
      
      router.push('/admin/dashboard')
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Admin login failed')
    }
  }

  const agentLogin = async (email: string, password: string) => {
    try {
      const response = await axios.post('/api/auth/agent-login', { email, password })
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(user)
      
      router.push('/agent/dashboard')
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Agent login failed')
    }
  }

  const register = async (userData: RegisterData) => {
    try {
      const response = await axios.post('/api/auth/register', userData)
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
      setUser(user)
      
      router.push('/dashboard')
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Registration failed')
    }
  }

  const agentRegister = async (agentData: AgentRegisterData) => {
    try {
      const response = await axios.post('/api/agents/register', agentData)
      
      // Agent registration doesn't automatically log in
      // They need to wait for admin approval
      router.push('/agent/registration-success')
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Agent registration failed')
    }
  }

  const logout = () => {
    localStorage.removeItem('token')
    delete axios.defaults.headers.common['Authorization']
    setUser(null)
    router.push('/')
  }

  const updateUser = (userData: Partial<User>) => {
    if (user) {
      setUser({ ...user, ...userData })
    }
  }

  const value: AuthContextType = {
    user,
    loading,
    login,
    adminLogin,
    agentLogin,
    register,
    agentRegister,
    logout,
    updateUser,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
