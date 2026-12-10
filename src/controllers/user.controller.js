import {asyncHandler} from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/user.model.js";
import { uploadCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import jwt from "jsonwebtoken";

const registerUser =asyncHandler(async(req,res)=>{
    //get user detail from frontend 
    // Validation -not empty 
    // check if user already exist
    //check for images and avatar
    //upload to cloudinary,avatar
    // create user object-create entry in db
    //remove the password and refresh token field from response
    //check for user creation
    //return response 

    const{fullname,email,username,password}=req.body
    console.log("email :",email);
    if(
        [fullname,email,username,password].some(field => !field || field.trim() === "")
    ){
        throw new ApiError(400,"All field are mandatory")
    }
   const existedUser=await User.findOne({
        $or:[{username},{email}]
    })
    if(existedUser){
        throw new ApiError(409,"User already exists with username or email")
    }
    
    const avatarLocalPath=req.files?.avatar?.[0]?.path;
    
    let coverImageLocalPath;

if (
    req.files &&
    Array.isArray(req.files.coverImage) &&
    req.files.coverImage.length > 0
) {
    coverImageLocalPath = req.files.coverImage[0].path;
}

    if(!avatarLocalPath){
        throw new ApiError(400,"avatar file is required")
    }
    const avatar=await uploadCloudinary(avatarLocalPath)
    const coverImage=await uploadCloudinary(coverImageLocalPath)

    if(!avatar){
        throw new ApiError(400,"avatar file is required")
    }

    const user=await User.create({
        fullname,
        avatar:avatar.url,
        coverImage:coverImage?.url ||"",
        email,
        password,
        username:username.toLowerCase()
    })
    const createdUser= await  User.findById(user._id).select(
        "-password -refreshToken"

    )
    if(!createdUser){
        throw new ApiError(500,"server error")
    }
    return res.status(201).json(
        new ApiResponse(200,createdUser,"User registered succ essfully")
    )


})


const generateAccessAndRefreshToken=async(userId)=>{
    try{
        const user=await User.findById(userId)
        const accessToken=user.generateAcessToken()
        const refreshToken=user.generateRefreshToken()
        user.refreshToken=refreshToken
        await user.save({validateBeforeSave:false})

        return {accessToken,refreshToken}

    }catch(error){
        throw new ApiError(500,"Something went wrong while generating acess and refresh token")
    }
}


const loginUser= asyncHandler(async(req,res)=>{
    //req body->data
    //username or email
    //find the user
    //password check
    //acess and refresh token
    //send cookie

    const {email,username,password}=req.body

    if(!username && !email){
        throw new ApiError(400,"username or password is required")
    }

    const user= await User.findOne({
        $or:[{username},{email}]
    })

    if(!user){
        throw new ApiError(404,"user not found")
    }

    const isPasswordValid=await user.isPasswordCorrect(password)

    if(!isPasswordValid){
        throw new ApiError(401,"Password is incorrect ")
    }

    const {accessToken,refreshToken}= await 
    generateAccessAndRefreshToken(user._id)

    const loggedInUser=await User.findById(user._id).select
    ("-password -refreshToken")
    

    const options={
        httpOnly:true,
        secure:true
    }

    return res.
    status(200)
    .cookie("accessToken",accessToken,options)
    .cookie("refreshToken",refreshToken,options)
    .json(
        new ApiResponse(
            200,
            {
                user:loggedInUser,accessToken,refreshToken
            },
            "user loggend in successfully"
        )
    )

})


const logoutUser=asyncHandler(async(req,res)=>{
     await User.findByIdAndUpdate(
        req.user._id,
        {
            $set:{
                refreshToken:undefined
            }
        },
        {
            new:true
        }
     )

     const options={
        httpOnly:true,
        secure:true
    }
    return res
    .status(200)
    .clearCookie("accessToken",options)
    .clearCookie("refreshToken",options)
    .json(new ApiResponse(200,{},"User logged out sucessfullly"))
})



const refreshAccessToken=asyncHandler(async(req,res)=>{
    const incomingRefreshToken=req.cookie.refreshToken ||req.body.refreshAccessToken

    if(!incomingRefreshToken){
        throw new ApiError(401,"Invalid Authorization")
    }
    try{
        const decodedToken=jwt.verify(
        incomingRefreshToken,
        process.env.REFRESH_TOKEN_SECRET
    )

    const user=await User.findById(decodedToken?._id)

    if(!user){
        throw new ApiError(401," Invalid Refresh Token")
    }
    if(incomingRefreshToken!== user?.refreshToken){
        throw new ApiError(401,"Refresh token is expierd")
    }

    const options ={
        httpOnly:true,
        secure:true
    }
    const {accessToken,newrefreshToken}=await generateAccessAndRefreshToken(user._id)

    return res
    .status(200)
    .cookie("accessToken",accessToken,options)
    .cookie("refreshToken",newrefreshToken,options)
    .json(
        new ApiResponse(
            200,
            {accessToken,refreshToken:newrefreshToken},
            "Acess token Refreshed"
        )
    )
    }catch(error){
       throw new ApiError(401,error?.message || "Invalid refresh Token ")
    }
    

})

const changeCurrentPassword=asyncHandler(async(req,res)=>{
    const{oldPassword,newPassword}=req.body
    const user=await User.findById(req.user?._id)
    const isPasswordCorrect=user.isPasswordCorrect(oldPassword)
    if(!isPasswordCorrect){
        throw new ApiError(400,"Invalid Old Password")
    }
    user.password=newPassword
    
    await user.save({validateBeforeSave:false})
    return res
    .status(200)
    .json(
        new ApiResponse(200,{},"Password is chnages sucessfully")
    )


})

const getCurrentUser=asyncHandler(async(req,res)=>{
    return res
    .status(200)
    .json(new ApiResponse(200,req.user,"current user fetched successfully"))
})


const updateAccountDetails=asyncHandler(async(req,res)=>{
    const{fullname,email}=req.body
    if(!fullname || !email){
        throw new ApiError(400,"All field are required")
    }
    const user=await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                fullname,
                email
            }

        },
        {new:true}
    ).select("-password")
    .json(
        new ApiResponse(200,user,"Account Info Updated")
    )



})


const updateUserAvatar=asyncHandler(async(req,res)=>{
   const avatarLocalpath= req.file?.path

   if(!avatarLocalpath){
    throw new ApiError(400,"Avatar file is Missing")
   }
   const avatar=uploadCloudinary(avatarLocalpath)

   if(!avatar){
    throw new ApiError(400,"Error while uploading avatar")
   }
   const user=await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                avatar:avatar.url
            }

        },
        {new:true}
    ).select("-password")
    .json(
        new ApiResponse(200,user,"Avatar updated sucessfully")
    )
})


const updateUserCoverimage=asyncHandler(async(req,res)=>{
   const coverImageLocalpath= req.file?.path

   if(!coverImageLocalpath){
    throw new ApiError(400,"Avatar file is Missing")
   }
   const coverImage=uploadCloudinary(coverImageLocalpath)

   if(!coverImage){
    throw new ApiError(400,"Error while uploading coverImage")
   }
   const user=await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                coverImage:coverImage.url
            }

        },
        {new:true}
    ).select("-password")
    .json(
        new ApiResponse(200,user,"coverImage updated sucessfully")
    )


})


const getUserChannelProfile=asyncHandler(async(req,res)=>{
    const {username}=req.params
    if(!username.trim()){
       throw new ApiError(400,"username is missing")
    }
    const channel=await User.aggregate([
        {
            $match:{
                username:username?.toLowerCase()
            }
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:_id,
                foreignField:"channel",
                as:"subscribers"
            }
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:_id,
                foreignField:"subscriber",
                as:"subscribedTo"
            }
        },{
            $addFields:{
                subscriberCount:{
                    $size:"$subscribers"
                },
                channelsSubscribedToCount:{
                    $size:"$subscribedTo"
                },
                isSubscribed:{
                    $cond:{
                        if:{$in:[req.user?._id,"$subscribers.subscriber"]},
                        then:true,
                        else:false,
                    }
                }
            }
        },
        {
            $project:{
                fullname:1,
                username:1,
                subscriberCount:1,
                channelsSubscribedToCount:1,
                isSubscribed:1,
                avatar:1,
                coverImage:1,
                email:1,

            }
        }
    ])
    if(!channel?.length){
        throw new ApiError(404,"channel does not exists ")
    }
    return res
    .status(200)
    .json(
        new ApiResponse(200,channel[0],"User channel feteched Successfully")
    )
})

export{
    registerUser,
    loginUser,
    logoutUser,
    refreshAccessToken,
    changeCurrentPassword,
    getCurrentUser,
    updateAccountDetails,
    updateUserAvatar,
    updateUserCoverimage,
    getUserChannelProfile

};
