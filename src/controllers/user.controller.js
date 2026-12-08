import {asyncHandler} from "../utils/asyncHandler.js";
import { ApiError } from "../utils/Apierror.js";
import { User } from "../models/user.model.js";
import { uploadCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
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
    const{fullName,email,username,password}=req.body
    console.log("email :",email);
    if(
        [fullName,email,username,password].some((field)=>field?.trim()==="")
    ){
        throw new ApiError(400,"All field are mandatory")
    }
   const existedUser= User.findOne({
        $or:[{username},{email}]
    })
    if(existedUser){
        throw new ApiError(409,"User already exists with username or email")
    }
    const avatarLocalPath=req.files?.avatar[0]?.path;
    const coverImageLocalPath=req.files?.coverImage[0]?.path;

    if(!avatarLocalPath){
        throw new ApiError(400,"avatar file is required")
    }
    const avatar=await uploadCloudinary(avatarLocalPath)
    const coverImage=await uploadCloudinary(coverImageLocalPath)

    if(!avatar){
        throw new ApiError(400,"avatar file is required")
    }

    const user=await User.create({
        fullName,
        avatar:avatar.url,
        coverImage:coverImage?.url ||"",
        email,
        password,
        username:username.toLowerCase()
    })
    const createdUser= await  User.findById(user._id).select(
        "-password-refreshToken"

    )
    if(!createdUser){
        throw new ApiError(500,"server error")
    }
    return res.status(201).json(
        new ApiResponse(200,createdUser,"User registered succ essfully")
    )


})

export{registerUser}; 