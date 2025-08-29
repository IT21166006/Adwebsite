'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { MapPin, Calendar, User, Building2 } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface Post {
  id: number
  title: string
  description: string
  price: number
  location: string
  category: string
  images: string[]
  firstName: string
  lastName: string
  role: string
  created_at: string
}

interface PostCardProps {
  post: Post
}

const PostCard: React.FC<PostCardProps> = ({ post }) => {
  const truncateText = (text: string, maxLength: number) => {
    if (text.length <= maxLength) return text
    return text.substring(0, maxLength) + '...'
  }

  const formatPrice = (price: number) => {
    if (price === 0) return 'Contact for price'
    return `Rs. ${price.toLocaleString()}`
  }

  const getRoleIcon = (role: string) => {
    return role === 'agent' ? <Building2 className="w-4 h-4" /> : <User className="w-4 h-4" />
  }

  const getRoleColor = (role: string) => {
    return role === 'agent' ? 'text-blue-600' : 'text-gray-600'
  }

  return (
    <Link href={`/posts/${post.id}`}>
      <div className="card hover:shadow-lg transition-all duration-300 hover:-translate-y-1 cursor-pointer group">
        {/* Image Section */}
        <div className="relative h-48 mb-4 overflow-hidden rounded-lg">
          {post.images && post.images.length > 0 ? (
            <Image
              src={post.images[0]}
              alt={post.title}
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full bg-gray-200 flex items-center justify-center">
              <span className="text-gray-400 text-sm">No Image</span>
            </div>
          )}
          
          {/* Category Badge */}
          <div className="absolute top-2 left-2">
            <span className="bg-primary-600 text-white text-xs px-2 py-1 rounded-full">
              {post.category}
            </span>
          </div>
          
          {/* Price Badge */}
          {post.price > 0 && (
            <div className="absolute top-2 right-2">
              <span className="bg-green-600 text-white text-xs px-2 py-1 rounded-full font-medium">
                {formatPrice(post.price)}
              </span>
            </div>
          )}
        </div>

        {/* Content Section */}
        <div className="space-y-3">
          {/* Title */}
          <h3 className="font-semibold text-lg text-gray-900 group-hover:text-primary-600 transition-colors line-clamp-2">
            {post.title}
          </h3>

          {/* Description */}
          <p className="text-gray-600 text-sm line-clamp-2">
            {truncateText(post.description, 100)}
          </p>

          {/* Location */}
          <div className="flex items-center text-gray-500 text-sm">
            <MapPin className="w-4 h-4 mr-1" />
            <span>{post.location}</span>
          </div>

          {/* User Info and Date */}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center space-x-2">
              <div className={`flex items-center space-x-1 ${getRoleColor(post.role)}`}>
                {getRoleIcon(post.role)}
                <span className="font-medium">
                  {post.firstName} {post.lastName}
                </span>
              </div>
            </div>
            
            <div className="flex items-center text-gray-500">
              <Calendar className="w-4 h-4 mr-1" />
              <span>{formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}</span>
            </div>
          </div>
        </div>

        {/* Hover Effect Overlay */}
        <div className="absolute inset-0 bg-primary-600 opacity-0 group-hover:opacity-10 transition-opacity duration-300 rounded-lg pointer-events-none" />
      </div>
    </Link>
  )
}

export default PostCard
