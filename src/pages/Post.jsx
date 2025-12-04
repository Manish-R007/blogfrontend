import React, { useEffect, useState, useMemo, lazy, Suspense } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import appwriteService from "../appwrite/config";
import Button from "../components/Button";
import Container from "../components/container/Container";
import parse from "html-react-parser";
import { useSelector } from "react-redux";

// Lazy load heavy components
const Comments = lazy(() => import("../components/Comments"));
const ShareButtons = lazy(() => import("../components/ShareButtons"));

function Post() {
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [isVisible, setIsVisible] = useState(false); // For lazy loading
  const { slug } = useParams();
  const navigate = useNavigate();
  
  const rawUserData = useSelector((state) => state.auth.userData);
  const userData = rawUserData?.userData || rawUserData;
  
  const isAuthor = post && userData ? post.userId === userData.$id : false;

  // Optimized deletePost function
  const deletePost = async () => {
    if (!post) {
      console.error("❌ No post data available for deletion");
      alert("Cannot delete post: Post data not available");
      return;
    }

    if (!window.confirm('Are you sure you want to delete this post? This action cannot be undone.')) {
      return;
    }

    setDeleting(true);
    try {
      console.log("🗑️ Attempting to delete post:", {
        postId: post.$id,
        title: post.title,
        slug: post.slug
      });
      
      const success = await appwriteService.deletePost(post.$id);
      
      if (success) {
        console.log("✅ Post deleted successfully");
        
        // Optional: Also delete the featured image if it exists
        if (post.featuredImage) {
          try {
            await appwriteService.deleteFile(post.featuredImage);
            console.log("✅ Featured image deleted successfully");
          } catch (imageError) {
            console.warn("⚠️ Could not delete featured image:", imageError);
          }
        }
        
        alert("Post deleted successfully!");
        navigate("/");
      } else {
        throw new Error('Appwrite service returned false');
      }
    } catch (err) {
      console.error("💥 Error deleting post:", err);
      const errorMessage = err.message || "Failed to delete post. Please try again.";
      setError(errorMessage);
      alert(`Error: ${errorMessage}`);
    } finally {
      setDeleting(false);
    }
  };

  // Optimized image loading
  const loadImage = async (fileId) => {
    if (!fileId) {
      setImageError(true);
      return null;
    }

    try {
      // Use smaller preview for mobile
      const isMobile = window.innerWidth <= 768;
      const width = isMobile ? 800 : 1200;
      const height = isMobile ? 600 : 800;
      
      const previewUrl = appwriteService.getFilePreview(fileId, width, height, 85);
      
      // Preload image
      const img = new Image();
      img.src = previewUrl;
      
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        setTimeout(() => reject(new Error('Image load timeout')), 10000);
      });
      
      return previewUrl;
    } catch (error) {
      console.error("❌ Error loading image:", error);
      // Fallback to basic view
      try {
        return appwriteService.getFileView(fileId);
      } catch (fallbackError) {
        console.error("❌ Fallback also failed:", fallbackError);
        return null;
      }
    }
  };

  // Optimized fetch with debouncing
  useEffect(() => {
    console.log("🔍 Post component mounted");
    console.log("🔍 Slug from URL:", slug);
    
    const fetchPost = async () => {
      if (!slug) {
        console.log("❌ No slug provided, redirecting to home");
        navigate("/");
        return;
      }

      try {
        setLoading(true);
        setError("");
        setImageError(false);
        console.log("🔄 Fetching post with slug:", slug);
        
        const postData = await appwriteService.getPost(slug);
        
        if (postData) {
          console.log("✅ Post fetched successfully");
          
          // Set post data first (most important)
          setPost(postData);
          
          // Load image in background
          if (postData.featuredImage) {
            loadImage(postData.featuredImage)
              .then(url => {
                if (url) {
                  setImageUrl(url);
                } else {
                  setImageError(true);
                }
              })
              .catch(err => {
                console.error("Image load error:", err);
                setImageError(true);
              });
          } else {
            setImageError(true);
          }
        } else {
          console.log("❌ Post not found or returned false");
          setError("Post not found. It may have been deleted or the link is incorrect.");
        }
      } catch (err) {
        console.error("💥 Error fetching post:", err);
        setError("Failed to load post. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchPost();
    
    // Set visibility for lazy loading
    const timer = setTimeout(() => setIsVisible(true), 100);
    
    return () => clearTimeout(timer);
  }, [slug, navigate]);

  // Optimize parsed content with memoization
  // Optimize parsed content with memoization - SIMPLIFIED VERSION
const parsedContent = useMemo(() => {
  if (!post || !post.content) return null;
  
  try {
    // Clean up HTML before parsing - SIMPLER APPROACH
    const cleanContent = post.content
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/style="[^"]*"/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    
    // Use parse with minimal replacements
    const parsed = parse(cleanContent, {
      replace: (domNode) => {
        // Only handle specific problematic elements
        if (domNode.type === 'tag') {
          // Add loading=lazy to images
          if (domNode.name === 'img' && domNode.attribs) {
            domNode.attribs.loading = 'lazy';
            domNode.attribs.decoding = 'async';
            domNode.attribs.className = domNode.attribs.className 
              ? `${domNode.attribs.className} max-w-full h-auto rounded-lg my-4`
              : 'max-w-full h-auto rounded-lg my-4';
          }
          
          // Add target=_blank to external links
          if (domNode.name === 'a' && domNode.attribs && domNode.attribs.href) {
            domNode.attribs.target = '_blank';
            domNode.attribs.rel = 'noopener noreferrer';
            domNode.attribs.className = domNode.attribs.className 
              ? `${domNode.attribs.className} text-blue-400 hover:text-blue-300 underline transition-colors`
              : 'text-blue-400 hover:text-blue-300 underline transition-colors';
          }
        }
        
        // Return undefined to let the parser handle it normally
        return undefined;
      }
    });
    
    // Wrap in a container with proper styling
    return (
      <div className="browser-css text-gray-200 leading-relaxed space-y-4 md:space-y-6">
        {parsed}
      </div>
    );
    
  } catch (error) {
    console.error("Error parsing content:", error);
    // Fallback: render as plain text
    return (
      <div className="text-gray-200 whitespace-pre-wrap leading-relaxed text-[1.05rem] space-y-4">
        {post.content.replace(/<[^>]*>/g, ' ')}
      </div>
    );
  }
}, [post]);

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen py-14 px-4 flex justify-center bg-gradient-to-br from-[#101820] via-[#152232] to-[#0e1724] text-gray-100">
        <Container>
          <div className="max-w-2xl mx-auto text-center">
            <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-8 backdrop-blur-xl">
              <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">⚠️</span>
              </div>
              <h2 className="text-2xl font-bold text-red-300 mb-3">Error</h2>
              <p className="text-red-200/80 mb-6">{error}</p>
              <div className="flex gap-4 justify-center">
                <Button
                  onClick={() => navigate("/")}
                  bgColor="bg-blue-500 hover:bg-blue-600"
                  className="text-white px-6 py-2 rounded-lg"
                >
                  🏠 Go Home
                </Button>
                <Button
                  onClick={() => window.location.reload()}
                  bgColor="bg-gray-600 hover:bg-gray-700"
                  className="text-white px-6 py-2 rounded-lg"
                >
                  🔄 Try Again
                </Button>
              </div>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  // Enhanced loading state with skeleton
  // Enhanced loading state with skeleton
if (loading) {
  return (
    <div className="min-h-screen py-14 px-4 flex justify-center bg-gradient-to-br from-[#101820] via-[#152232] to-[#0e1724] text-gray-100">
      <Container>
        <div className="max-w-4xl mx-auto">
          {/* Skeleton loader */}
          <div className="rounded-3xl overflow-hidden border border-blue-400/20 bg-gradient-to-b from-[#16273d]/90 to-[#0f1c2d]/95 backdrop-blur-xl">
            {/* Image skeleton - INCREASED HEIGHT */}
            <div className="w-full h-72 sm:h-80 md:h-[450px] bg-gradient-to-r from-gray-700 via-gray-800 to-gray-700 animate-pulse rounded-t-3xl"></div>
            
            <div className="p-6 md:p-10 space-y-4">
              {/* Rest of skeleton remains the same */}
              <div className="h-8 bg-gray-600/50 rounded-lg animate-pulse w-3/4 mx-auto"></div>
              
              <div className="flex items-center justify-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gray-600/50 animate-pulse"></div>
                <div className="space-y-2">
                  <div className="h-4 bg-gray-600/50 rounded animate-pulse w-32"></div>
                  <div className="h-3 bg-gray-600/50 rounded animate-pulse w-24"></div>
                </div>
              </div>
              
              <div className="space-y-3 mt-6">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="space-y-2">
                    <div className="h-4 bg-gray-600/50 rounded animate-pulse w-full"></div>
                    <div className="h-4 bg-gray-600/50 rounded animate-pulse w-5/6"></div>
                    <div className="h-4 bg-gray-600/50 rounded animate-pulse w-4/6"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}

  return post ? (
    <div className="min-h-screen py-8 md:py-14 px-3 md:px-4 flex justify-center bg-gradient-to-br from-[#101820] via-[#152232] to-[#0e1724] text-gray-100">
      <Container>
        <div className="max-w-4xl mx-auto">
          {/* Blog Post Card */}
          <div className="rounded-2xl md:rounded-3xl overflow-hidden border border-blue-400/20 shadow-[0_0_30px_rgba(0,0,0,0.3)] bg-gradient-to-b from-[#16273d]/90 to-[#0f1c2d]/95 backdrop-blur-xl transition-all duration-300 hover:shadow-[0_0_50px_rgba(0,180,255,0.2)] hover:border-blue-500/30">
            
            {/* Hero Image - Optimized for mobile */}
            {/* Hero Image - INCREASED HEIGHT */}
<div className="relative">
  {imageUrl && !imageError ? (
    <div className="w-full h-64 sm:h-80 md:h-[450px] lg:h-[550px] xl:h-[600px] overflow-hidden rounded-t-2xl md:rounded-t-3xl">
      <img
        src={imageUrl}
        alt={post.title}
        className="w-full h-full object-cover object-center"
        loading="eager"
        decoding="async"
        fetchPriority="high"
        onError={(e) => {
          console.error("❌ Image failed to load");
          setImageError(true);
          e.target.style.display = 'none';
        }}
        onLoad={() => console.log("✅ Image loaded")}
        sizes="(max-width: 640px) 100vw, (max-width: 768px) 100vw, (max-width: 1024px) 100vw, 1200px"
      />
    </div>
  ) : (
    <div className="w-full h-64 sm:h-80 md:h-[450px] lg:h-[550px] xl:h-[600px] bg-gradient-to-br from-gray-700 to-gray-800 rounded-t-2xl md:rounded-t-3xl flex items-center justify-center">
      <div className="text-center text-gray-400">
        <span className="text-3xl md:text-4xl mb-2 block">🖼️</span>
        <p className="text-sm md:text-base">Featured Image</p>
        <p className="text-xs md:text-sm mt-2">Image not available</p>
      </div>
    </div>
  )}
  
  {/* Gradient overlay - lighter on mobile */}
  <div className="absolute inset-0 bg-gradient-to-t from-[#0f1c2d]/80 via-transparent to-transparent" />
  
  {/* Author Actions - Mobile optimized */}
  {userData && isAuthor && (
    <div className="absolute right-3 top-3 md:right-5 md:top-5 flex flex-col md:flex-row gap-2">
      <Link to={`/edit-post/${post.$id}`}>
        <Button
          bgColor="bg-blue-500/90 hover:bg-blue-600"
          className="text-white text-sm px-3 py-1.5 md:px-4 md:py-2 rounded-lg shadow-md transition-all hover:scale-105 backdrop-blur-sm"
        >
          <span className="hidden md:inline">✏️ Edit</span>
          <span className="md:hidden">✏️</span>
        </Button>
      </Link>
      <Button
        bgColor="bg-red-500/90 hover:bg-red-600"
        onClick={deletePost}
        disabled={deleting}
        className="text-white text-sm px-3 py-1.5 md:px-4 md:py-2 rounded-lg shadow-md transition-all hover:scale-105 backdrop-blur-sm disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {deleting ? (
          <div className="flex items-center justify-center gap-2">
            <div className="w-3 h-3 md:w-4 md:h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            <span className="hidden md:inline">Deleting...</span>
          </div>
        ) : (
          <>
            <span className="hidden md:inline">🗑️ Delete</span>
            <span className="md:hidden">🗑️</span>
          </>
        )}
      </Button>
    </div>
  )}
</div>

            {/* Content Section - Optimized for mobile */}
            <div className="p-4 md:p-8 lg:p-10 bg-gradient-to-br from-[#192a3c]/90 via-[#152536]/90 to-[#0e1b2a]/90 text-gray-100">
              {/* Title - Responsive font sizes */}
              <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold text-center text-blue-300 mb-4 md:mb-6 tracking-wide drop-shadow-[0_0_8px_rgba(0,150,255,0.3)] leading-tight">
                {post.title}
              </h1>

              {/* Content with virtualization for long posts */}
              <div className="browser-css text-gray-200 leading-relaxed space-y-4 md:space-y-6 transition-all duration-500 overflow-hidden">
                {parsedContent}
                
                {/* Progressive loading indicator for very long content */}
                {post.content && post.content.length > 10000 && (
                  <div className="text-center py-4">
                    <div className="inline-flex items-center gap-2 text-gray-400 text-sm">
                      <div className="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                      <span>Content loaded</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Divider Glow */}
              <div className="w-16 md:w-24 h-[1px] md:h-[2px] bg-gradient-to-r from-transparent via-blue-500/60 to-transparent mx-auto my-6 md:my-10" />

              {/* Author Info */}
              <div className="text-center space-y-2 md:space-y-3">
                <p className="text-blue-300 font-medium text-base md:text-lg">
                  ✨ Written by <span className="text-blue-400 font-semibold">{post.userName || post.userEmail?.split('@')[0] || 'Anonymous'}</span>
                </p>
                {post.userEmail && (
                  <p className="text-blue-300/60 text-xs md:text-sm">{post.userEmail}</p>
                )}
                <p className="text-blue-300/40 text-xs">
                  📅 Published on {post.$createdAt ? new Date(post.$createdAt).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  }) : 'Unknown date'}
                </p>
              </div>

              {/* Lazy Load Share Buttons */}
              {isVisible && (
                <Suspense fallback={
                  <div className="mt-8 flex justify-center">
                    <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                }>
                  <ShareButtons 
                    title={post.title}
                    url={window.location.href}
                  />
                </Suspense>
              )}

              {/* Lazy Load Comments - Only render when needed */}
              {isVisible && (
                <Suspense fallback={
                  <div className="mt-12">
                    <div className="h-8 bg-gray-700/50 rounded-lg w-32 mb-4 animate-pulse"></div>
                    <div className="space-y-4">
                      {[1, 2, 3].map(i => (
                        <div key={i} className="bg-gray-800/30 rounded-xl p-4 border border-gray-700/30">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-8 h-8 rounded-full bg-gray-600/50 animate-pulse"></div>
                            <div className="space-y-2">
                              <div className="h-4 bg-gray-600/50 rounded animate-pulse w-24"></div>
                              <div className="h-3 bg-gray-600/50 rounded animate-pulse w-16"></div>
                            </div>
                          </div>
                          <div className="h-4 bg-gray-600/50 rounded animate-pulse w-full"></div>
                          <div className="h-4 bg-gray-600/50 rounded animate-pulse w-5/6 mt-2"></div>
                        </div>
                      ))}
                    </div>
                  </div>
                }>
                  <Comments blogId={post.$id} />
                </Suspense>
              )}

              {/* Back to home button */}
              <div className="text-center mt-8 md:mt-12 pt-6 md:pt-8 border-t border-blue-500/20">
                <Button
                  onClick={() => navigate("/")}
                  bgColor="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                  className="text-white px-6 py-2.5 md:px-8 md:py-3.5 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all hover:scale-105 text-sm md:text-base"
                >
                  ← Back to Home
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </div>
  ) : null;
}

export default Post;