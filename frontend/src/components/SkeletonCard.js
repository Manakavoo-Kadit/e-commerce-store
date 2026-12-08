import React from 'react';

export const SkeletonCard = () => (
  <div className="bg-white rounded-xl border border-gray-100 overflow-hidden shadow-soft animate-pulse">
    <div className="h-52 bg-gray-200" />
    <div className="p-4 space-y-3">
      <div className="h-3 bg-gray-200 rounded w-1/3" />
      <div className="h-4 bg-gray-200 rounded w-3/4" />
      <div className="h-4 bg-gray-200 rounded w-1/2" />
      <div className="h-6 bg-gray-200 rounded w-1/3 mt-2" />
      <div className="h-10 bg-gray-200 rounded-lg w-full mt-3" />
    </div>
  </div>
);

export const SkeletonGrid = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
    {[...Array(count)].map((_, idx) => (
      <SkeletonCard key={idx} />
    ))}
  </div>
);
