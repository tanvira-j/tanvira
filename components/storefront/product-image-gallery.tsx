"use client"

import { useState } from "react"
import Image from "next/image"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { getBlurPlaceholderProps } from "@/sanity/lib/image"

type ProductImage = {
  url: string
  alt?: string
  lqip?: string | null
}

const THUMBNAILS_PER_PAGE = 5

export function ProductImageGallery({
  images,
  productName,
}: {
  images: ProductImage[]
  productName: string
}) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [thumbnailStart, setThumbnailStart] = useState(0)
  const selectedImage = images[selectedIndex] ?? images[0]
  const hasMultipleImages = images.length > 1
  const hasThumbnailPages = images.length > 6
  const lastThumbnailStart = Math.max(0, images.length - THUMBNAILS_PER_PAGE)
  const visibleImages = hasThumbnailPages
    ? images.slice(thumbnailStart, thumbnailStart + THUMBNAILS_PER_PAGE)
    : images

  function showThumbnailPage(start: number) {
    setThumbnailStart(start)
    setSelectedIndex(start)
  }

  return (
    <>
      <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
        {selectedImage?.url ? (
          <Image
            src={selectedImage.url}
            alt={selectedImage.alt ?? productName}
            fill
            preload={selectedIndex === 0}
            sizes="(min-width: 640px) 50vw, 100vw"
            className="object-cover"
            {...getBlurPlaceholderProps(selectedImage.lqip)}
          />
        ) : null}
      </div>

      {hasMultipleImages ? (
        <div
          role="group"
          aria-label="Product images"
          className="flex items-center gap-2"
        >
          {hasThumbnailPages ? (
            <button
              type="button"
              onClick={() =>
                showThumbnailPage(Math.max(0, thumbnailStart - THUMBNAILS_PER_PAGE))
              }
              disabled={thumbnailStart === 0}
              aria-label="Show previous product images"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
          ) : null}

          <div
            className={
              hasThumbnailPages
                ? "flex min-w-0 flex-1 items-center justify-between gap-2"
                : "flex flex-wrap gap-2"
            }
          >
            {visibleImages.map((image, index) => {
              const imageIndex = hasThumbnailPages ? thumbnailStart + index : index
              const isSelected = imageIndex === selectedIndex

              return (
                <button
                  key={`${image.url}-${imageIndex}`}
                  type="button"
                  onClick={() => setSelectedIndex(imageIndex)}
                  aria-label={`Show image ${imageIndex + 1} of ${images.length}`}
                  aria-pressed={isSelected}
                  className={`relative aspect-square overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    hasThumbnailPages
                      ? "min-w-0 max-w-14 flex-1"
                      : "size-10 shrink-0 sm:size-14"
                  } ${
                    isSelected
                      ? "border-2 border-primary"
                      : "border border-border hover:border-primary/60"
                  }`}
                >
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 56px, 40px"
                    className="object-cover"
                    {...getBlurPlaceholderProps(image.lqip)}
                  />
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-1/3 bg-white/60"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>

          {hasThumbnailPages ? (
            <button
              type="button"
              onClick={() =>
                showThumbnailPage(
                  Math.min(thumbnailStart + THUMBNAILS_PER_PAGE, lastThumbnailStart)
                )
              }
              disabled={thumbnailStart >= lastThumbnailStart}
              aria-label="Show more product images"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
